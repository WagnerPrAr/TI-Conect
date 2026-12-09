import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';

let app: FastifyInstance;
let adminToken = '';
let techToken = '';
let userToken = '';
let prodSectorId = 0;

describe('TI Conect API — Testes Automatizados (Etapa 2)', () => {
  before(async () => {
    const prodSector = await prisma.sector.create({ data: { name: 'Produção' } });
    const tiSector = await prisma.sector.create({ data: { name: 'TI' } });
    prodSectorId = prodSector.id;

    const passwordHash = await bcrypt.hash('123456', 10);

    await prisma.user.create({
      data: {
        name: 'Gestor Teste',
        email: 'admin@test.local',
        passwordHash,
        role: 'ADMIN',
        shift: 'Comercial',
        sectorId: tiSector.id,
      },
    });

    await prisma.user.create({
      data: {
        name: 'Técnico Teste',
        email: 'tech@test.local',
        passwordHash,
        role: 'TECH',
        shift: 'Comercial',
        sectorId: tiSector.id,
      },
    });

    await prisma.user.create({
      data: {
        name: 'Operador Teste',
        email: 'user@test.local',
        passwordHash,
        role: 'USER',
        shift: '1º Turno',
        sectorId: prodSector.id,
      },
    });

    app = await buildApp({ logger: false, enableRateLimit: false });
    await app.ready();

    const loginAs = async (email: string) => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/login',
        payload: { email, password: '123456' },
      });
      assert.equal(res.statusCode, 200);
      return res.json().token as string;
    };

    adminToken = await loginAs('admin@test.local');
    techToken = await loginAs('tech@test.local');
    userToken = await loginAs('user@test.local');
  });

  after(async () => {
    await app.close();
    await prisma.$disconnect();

    const dbBase = path.resolve(process.cwd(), 'prisma/test.db');
    for (const suffix of ['', '-journal', '-shm', '-wal']) {
      fs.rmSync(`${dbBase}${suffix}`, { force: true });
    }
  });

  it('1. GET /health retorna 200 e headers de segurança OWASP', async () => {
    const res = await app.inject({ method: 'GET', url: '/health' });
    assert.equal(res.statusCode, 200);
    const body = res.json();
    assert.equal(body.status, 'ok');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-frame-options'], 'DENY');
  });

  it('2. Auth & RBAC bloqueiam acesso não autenticado e rotas restritas', async () => {
    const badLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'user@test.local', password: 'wrong-password' },
    });
    assert.equal(badLogin.statusCode, 401);

    const noAuth = await app.inject({ method: 'GET', url: '/tickets' });
    assert.equal(noAuth.statusCode, 401);

    const userListDenied = await app.inject({
      method: 'GET',
      url: '/users',
      headers: { authorization: `Bearer ${userToken}` },
    });
    assert.equal(userListDenied.statusCode, 403);

    const reportDenied = await app.inject({
      method: 'GET',
      url: '/reports/summary',
      headers: { authorization: `Bearer ${userToken}` },
    });
    assert.equal(reportDenied.statusCode, 403);
  });

  it('3. Admin CRUD de Setores e Usuários com proteção de duplicidade, uso e conta desativada', async () => {
    // Criar setor
    const secRes = await app.inject({
      method: 'POST',
      url: '/sectors',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Expedição' },
    });
    assert.equal(secRes.statusCode, 201);
    const expSectorId = secRes.json().id as number;

    // Impedir duplicado (case-insensitive)
    const dupSecRes = await app.inject({
      method: 'POST',
      url: '/sectors',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'expedição' },
    });
    assert.equal(dupSecRes.statusCode, 409);

    // Criar usuário
    const createUserRes = await app.inject({
      method: 'POST',
      url: '/users',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'Novo Colaborador',
        email: 'novo@test.local',
        password: 'password123',
        role: 'USER',
        shift: '2º Turno',
        sectorId: expSectorId,
      },
    });
    assert.equal(createUserRes.statusCode, 201);
    const createdUser = createUserRes.json();
    assert.equal(createdUser.passwordHash, undefined);
    assert.equal(createdUser.email, 'novo@test.local');

    // Tentar excluir setor em uso -> 409
    const delUsedSectorRes = await app.inject({
      method: 'DELETE',
      url: `/sectors/${expSectorId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delUsedSectorRes.statusCode, 409);

    // Login do novo usuário antes de desativar
    const newUserLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'novo@test.local', password: 'password123' },
    });
    assert.equal(newUserLogin.statusCode, 200);
    const newUserToken = newUserLogin.json().token as string;

    // Desativar usuário
    const deactivateRes = await app.inject({
      method: 'PATCH',
      url: `/users/${createdUser.id}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { active: false },
    });
    assert.equal(deactivateRes.statusCode, 200);
    assert.equal(deactivateRes.json().active, false);

    // Novo login deve falhar (401) e token antigo também deve ser rejeitado (401)
    const reloginDisabled = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'novo@test.local', password: 'password123' },
    });
    assert.equal(reloginDisabled.statusCode, 401);

    const oldTokenUse = await app.inject({
      method: 'GET',
      url: '/tickets',
      headers: { authorization: `Bearer ${newUserToken}` },
    });
    assert.equal(oldTokenUse.statusCode, 401);

    // Impedir auto-desativação do admin
    const meRes = await app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const adminId = meRes.json().id as number;
    const selfDisable = await app.inject({
      method: 'PATCH',
      url: `/users/${adminId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { active: false },
    });
    assert.equal(selfDisable.statusCode, 400);

    // Criar setor vazio e excluir com sucesso (200)
    const tempSecRes = await app.inject({
      method: 'POST',
      url: '/sectors',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { name: 'Temporário' },
    });
    assert.equal(tempSecRes.statusCode, 201);
    const delEmptySec = await app.inject({
      method: 'DELETE',
      url: `/sectors/${tempSecRes.json().id}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delEmptySec.statusCode, 200);
    assert.equal(delEmptySec.json().deleted, true);
  });

  it('4. Triagem, hardening de anexo SVG, abertura de 5 chamados e Alerta Preventivo', async () => {
    // Rejeitar SVG em attachmentDataUrl
    const svgReject = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        title: 'Teste SVG XSS',
        description: 'Tentativa de envio de anexo SVG não permitido',
        category: 'Software',
        urgency: 'LOW',
        sectorId: prodSectorId,
        shift: '1º Turno',
        attachmentDataUrl: 'data:image/svg+xml;base64,PHN2Zy8+',
      },
    });
    assert.equal(svgReject.statusCode, 400);

    // Registrar triagem resolvida
    const triageRes = await app.inject({
      method: 'POST',
      url: '/triage/resolved',
      headers: { authorization: `Bearer ${userToken}` },
      payload: { answers: { restarted: true, cables_checked: true } },
    });
    assert.equal(triageRes.statusCode, 201);
    assert.equal(triageRes.json().resolvedAtTriage, true);

    // Criar equipamento
    const eqRes = await app.inject({
      method: 'POST',
      url: '/equipments',
      headers: { authorization: `Bearer ${techToken}` },
      payload: {
        assetCode: 'IMP-900',
        type: 'Impressora',
        model: 'Zebra ZT411',
        sectorId: prodSectorId,
      },
    });
    assert.equal(eqRes.statusCode, 201);
    const eqId = eqRes.json().id as number;

    // Abrir 5 chamados vinculados ao mesmo equipamento -> 5º deve disparar alerta preventivo
    for (let i = 1; i <= 5; i++) {
      const tRes = await app.inject({
        method: 'POST',
        url: '/tickets',
        headers: { authorization: `Bearer ${userToken}` },
        payload: {
          title: `Falha recorrente #${i}`,
          description: `Impressora travando etiqueta na tentativa ${i}`,
          category: 'Impressora',
          urgency: i === 5 ? 'CRITICAL' : 'LOW',
          sectorId: prodSectorId,
          shift: '1º Turno',
          equipmentId: eqId,
          triageAnswers: { restarted: true },
        },
      });
      assert.equal(tRes.statusCode, 201);
      const body = tRes.json();
      assert.equal(body.preventiveAlertCreated, i === 5);
    }
  });

  it('5. Fluxo Técnico, Chat Emergencial (apenas CRITICAL) e Relatórios Gerenciais/CSV', async () => {
    const listRes = await app.inject({
      method: 'GET',
      url: '/tickets',
      headers: { authorization: `Bearer ${techToken}` },
    });
    assert.equal(listRes.statusCode, 200);
    const list = listRes.json() as Array<{ id: number; urgency: string }>;

    const lowTicket = list.find((t) => t.urgency === 'LOW');
    const criticalTicket = list.find((t) => t.urgency === 'CRITICAL');
    assert.ok(lowTicket);
    assert.ok(criticalTicket);

    // Atualizar status e adicionar nota técnica
    const statusRes = await app.inject({
      method: 'PATCH',
      url: `/tickets/${criticalTicket.id}/status`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: { status: 'IN_PROGRESS', note: 'Técnico iniciou atendimento emergencial' },
    });
    assert.equal(statusRes.statusCode, 200);
    assert.equal(statusRes.json().status, 'IN_PROGRESS');

    const noteRes = await app.inject({
      method: 'POST',
      url: `/tickets/${criticalTicket.id}/notes`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: { note: 'Cabeça de impressão limpa e recalibrada' },
    });
    assert.equal(noteRes.statusCode, 201);

    // Chat Emergencial bloqueado em LOW (400) e permitido em CRITICAL (201)
    const chatBlocked = await app.inject({
      method: 'POST',
      url: `/tickets/${lowTicket.id}/chat`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: { message: 'Mensagem não permitida em LOW' },
    });
    assert.equal(chatBlocked.statusCode, 400);

    const chatAllowed = await app.inject({
      method: 'POST',
      url: `/tickets/${criticalTicket.id}/chat`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: { message: 'Atendimento emergencial em andamento!' },
    });
    assert.equal(chatAllowed.statusCode, 201);

    // Relatório gerencial e CSV
    const summaryRes = await app.inject({
      method: 'GET',
      url: '/reports/summary?days=30',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(summaryRes.statusCode, 200);
    const summary = summaryRes.json();
    assert.ok(summary.preventiveAlerts.length >= 1);
    assert.equal(summary.totalTickets, 5);

    const csvRes = await app.inject({
      method: 'GET',
      url: '/reports/export.csv?days=30',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(csvRes.statusCode, 200);
    assert.match(String(csvRes.headers['content-type']), /text\/csv/);
    assert.match(csvRes.body, /Protocolo,Data Abertura,Titulo/);
  });
});
