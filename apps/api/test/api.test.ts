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
let supervisorToken = '';
let techToken = '';
let userToken = '';
let prodSectorId = 0;
let tiSectorId = 0;
let org1Id = 0;

describe('TI Conect API v1.0.0 — Suíte Completa de Testes', () => {
  before(async () => {
    const org1 = await prisma.organization.create({
      data: {
        name: 'Empresa Piloto 1',
        slug: 'empresa-piloto-1',
        plan: 'PRO',
        onboardingDone: true,
      },
    });
    org1Id = org1.id;

    const prodSector = await prisma.sector.create({
      data: { name: 'Produção', organizationId: org1Id },
    });
    const tiSector = await prisma.sector.create({
      data: { name: 'TI', organizationId: org1Id },
    });
    prodSectorId = prodSector.id;
    tiSectorId = tiSector.id;

    const passwordHash = await bcrypt.hash('123456', 10);

    await prisma.user.create({
      data: {
        name: 'Gestor Teste',
        email: 'admin@test.local',
        passwordHash,
        role: 'ADMIN',
        shift: 'Comercial',
        sectorId: tiSector.id,
        organizationId: org1Id,
      },
    });

    await prisma.user.create({
      data: {
        name: 'Supervisor Teste',
        email: 'supervisor@test.local',
        passwordHash,
        role: 'SUPERVISOR',
        shift: '1º Turno',
        sectorId: prodSector.id,
        organizationId: org1Id,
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
        organizationId: org1Id,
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
        organizationId: org1Id,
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
    supervisorToken = await loginAs('supervisor@test.local');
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

  it('2. Auth & RBAC bloqueiam acesso de Funcionário e Técnico a gestão e equipamentos', async () => {
    const badLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'user@test.local', password: 'wrong-password' },
    });
    assert.equal(badLogin.statusCode, 401);

    const noAuth = await app.inject({ method: 'GET', url: '/tickets' });
    assert.equal(noAuth.statusCode, 401);

    // USER e TECH são bloqueados no painel de gestão, custos, usuários e histórico/cadastro de equipamentos
    for (const restrictedToken of [userToken, techToken]) {
      const userListDenied = await app.inject({
        method: 'GET',
        url: '/users',
        headers: { authorization: `Bearer ${restrictedToken}` },
      });
      assert.equal(userListDenied.statusCode, 403);

      const reportDenied = await app.inject({
        method: 'GET',
        url: '/reports/summary',
        headers: { authorization: `Bearer ${restrictedToken}` },
      });
      assert.equal(reportDenied.statusCode, 403);

      const costsDenied = await app.inject({
        method: 'GET',
        url: '/reports/costs',
        headers: { authorization: `Bearer ${restrictedToken}` },
      });
      assert.equal(costsDenied.statusCode, 403);

      const csvDenied = await app.inject({
        method: 'GET',
        url: '/reports/export.csv',
        headers: { authorization: `Bearer ${restrictedToken}` },
      });
      assert.equal(csvDenied.statusCode, 403);

      const historyDenied = await app.inject({
        method: 'GET',
        url: '/equipments/1/history',
        headers: { authorization: `Bearer ${restrictedToken}` },
      });
      assert.equal(historyDenied.statusCode, 403);

      const createEqDenied = await app.inject({
        method: 'POST',
        url: '/equipments',
        headers: { authorization: `Bearer ${restrictedToken}` },
        payload: {
          assetCode: 'CPU-DENY',
          type: 'Desktop',
          model: 'Teste',
          sectorId: prodSectorId,
        },
      });
      assert.equal(createEqDenied.statusCode, 403);
    }

    // SUPERVISOR acessa relatórios, custos e lista de usuários, mas não cria conta ADMIN
    const supSummary = await app.inject({
      method: 'GET',
      url: '/reports/summary',
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(supSummary.statusCode, 200);

    const supCosts = await app.inject({
      method: 'GET',
      url: '/reports/costs',
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(supCosts.statusCode, 200);

    const supCreateAdmin = await app.inject({
      method: 'POST',
      url: '/users',
      headers: { authorization: `Bearer ${supervisorToken}` },
      payload: {
        name: 'Admin Nao Permitido',
        email: 'badadmin@test.local',
        password: 'password123',
        role: 'ADMIN',
        shift: 'Comercial',
        sectorId: tiSectorId,
      },
    });
    assert.equal(supCreateAdmin.statusCode, 403);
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

    // Criar equipamento via SUPERVISOR (TECH recebe 403)
    const techCreateEq = await app.inject({
      method: 'POST',
      url: '/equipments',
      headers: { authorization: `Bearer ${techToken}` },
      payload: {
        assetCode: 'IMP-TECH',
        type: 'Impressora',
        model: 'Não permitido',
        sectorId: prodSectorId,
      },
    });
    assert.equal(techCreateEq.statusCode, 403);

    const eqRes = await app.inject({
      method: 'POST',
      url: '/equipments',
      headers: { authorization: `Bearer ${supervisorToken}` },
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

  it('5. Fluxo Técnico, Chat Emergencial e Relatórios Gerenciais/CSV', async () => {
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
    assert.match(csvRes.body, /Custo Manutencao \(R\$\)/);
  });

  it('6. SLA por urgência, firstResponseAt e conformidade nos relatórios/CSV', async () => {
    const listRes = await app.inject({
      method: 'GET',
      url: '/tickets',
      headers: { authorization: `Bearer ${techToken}` },
    });
    assert.equal(listRes.statusCode, 200);
    const list = listRes.json() as Array<{
      id: number;
      urgency: string;
      sla: { targetMinutes: number; status: string };
    }>;

    const critical = list.find((t) => t.urgency === 'CRITICAL');
    const low = list.find((t) => t.urgency === 'LOW');
    assert.ok(critical);
    assert.ok(low);
    assert.equal(critical.sla.targetMinutes, 120);
    assert.equal(low.sla.targetMinutes, 2880);

    const detailRes = await app.inject({
      method: 'GET',
      url: `/tickets/${critical.id}`,
      headers: { authorization: `Bearer ${techToken}` },
    });
    assert.equal(detailRes.statusCode, 200);
    assert.ok(detailRes.json().firstResponseAt);

    const summaryRes = await app.inject({
      method: 'GET',
      url: '/reports/summary?days=30',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(summaryRes.statusCode, 200);
    const summary = summaryRes.json();
    assert.equal(typeof summary.slaStats.complianceRate, 'number');

    const csvRes = await app.inject({
      method: 'GET',
      url: '/reports/export.csv?days=30',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(csvRes.statusCode, 200);
    assert.match(csvRes.body, /SLA Status/);
  });

  it('7. Base de Conhecimento (FAQ): criação restrita a Supervisor/Admin, busca e exclusão', async () => {
    for (const denied of [userToken, techToken]) {
      const forbiddenRes = await app.inject({
        method: 'POST',
        url: '/knowledge',
        headers: { authorization: `Bearer ${denied}` },
        payload: {
          title: 'Tentativa não autorizada',
          category: 'Software',
          summary: 'Apenas Supervisores e Gestores publicam artigos',
          steps: '1. Passo de teste inválido.',
        },
      });
      assert.equal(forbiddenRes.statusCode, 403);
    }

    const createRes = await app.inject({
      method: 'POST',
      url: '/knowledge',
      headers: { authorization: `Bearer ${supervisorToken}` },
      payload: {
        title: 'Reiniciar spooler de impressão',
        category: 'Impressora',
        summary: 'Solução para fila travada no Windows.',
        steps: '1. Pressione Win+R.\n2. Reinicie o serviço Spooler.',
      },
    });
    assert.equal(createRes.statusCode, 201);
    const articleId = createRes.json().id as number;

    const searchRes = await app.inject({
      method: 'GET',
      url: '/knowledge?q=spooler',
      headers: { authorization: `Bearer ${userToken}` },
    });
    assert.equal(searchRes.statusCode, 200);
    const articles = searchRes.json() as Array<{ id: number; title: string }>;
    assert.ok(articles.some((a) => a.id === articleId));

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/knowledge/${articleId}`,
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(delRes.statusCode, 200);
    assert.equal(delRes.json().deleted, true);
  });

  it('8. Tempo Real (SSE /events): auth obrigatória e entrega de ticket:created', async () => {
    const unauth = await app.inject({ method: 'GET', url: '/events' });
    assert.equal(unauth.statusCode, 401);

    const sseApp = await buildApp({ logger: false, enableRateLimit: false });
    const baseUrl = await sseApp.listen({ port: 0, host: '127.0.0.1' });
    const controller = new AbortController();

    try {
      const response = await fetch(`${baseUrl}/events?token=${encodeURIComponent(techToken)}`, {
        signal: controller.signal,
      });
      assert.equal(response.status, 200);
      assert.match(String(response.headers.get('content-type')), /text\/event-stream/);
      assert.ok(response.body);

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const readUntil = async (needle: string) => {
        const deadline = Date.now() + 5000;
        while (!buffer.includes(needle)) {
          if (Date.now() > deadline) {
            throw new Error(`Timeout aguardando "${needle}" no stream SSE. Recebido:\n${buffer}`);
          }
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
        }
      };

      await readUntil('event: connected');

      const ticketRes = await sseApp.inject({
        method: 'POST',
        url: '/tickets',
        headers: { authorization: `Bearer ${userToken}` },
        payload: {
          title: 'Chamado SSE tempo real',
          description: 'Verificando entrega instantânea via Server-Sent Events',
          category: 'Rede / Internet',
          urgency: 'CRITICAL',
          sectorId: prodSectorId,
          shift: '1º Turno',
        },
      });
      assert.equal(ticketRes.statusCode, 201);

      await readUntil('event: ticket:created');
      assert.match(buffer, /Chamado SSE tempo real/);

      controller.abort();
      try {
        await reader.cancel();
      } catch {
        // Ignore abort cancel error
      }
    } finally {
      controller.abort();
      await sseApp.close();
    }
  });

  let org2Token = '';
  let org2SectorId = 0;

  it('9. Multi-Tenant & Isolamento Estrito entre organizações', async () => {
    const regRes = await app.inject({
      method: 'POST',
      url: '/auth/register-organization',
      payload: {
        organizationName: 'Empresa Beta Ltda',
        adminName: 'Admin Beta',
        email: 'admin@beta.local',
        password: 'password123',
        plan: 'PRO',
      },
    });
    assert.equal(regRes.statusCode, 201);
    const regBody = regRes.json();
    org2Token = regBody.token as string;
    assert.equal(regBody.user.organization.name, 'Empresa Beta Ltda');
    assert.equal(regBody.user.organization.onboardingDone, false);

    const org2SectorsRes = await app.inject({
      method: 'GET',
      url: '/sectors',
      headers: { authorization: `Bearer ${org2Token}` },
    });
    assert.equal(org2SectorsRes.statusCode, 200);
    const org2Sectors = org2SectorsRes.json() as Array<{ id: number; name: string }>;
    assert.equal(org2Sectors.length, 1);
    org2SectorId = org2Sectors[0].id;

    const eqRes = await app.inject({
      method: 'POST',
      url: '/equipments',
      headers: { authorization: `Bearer ${org2Token}` },
      payload: {
        assetCode: 'IMP-900',
        type: 'Impressora',
        model: 'HP LaserJet',
        sectorId: org2SectorId,
      },
    });
    assert.equal(eqRes.statusCode, 201);

    const tRes = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { authorization: `Bearer ${org2Token}` },
      payload: {
        title: 'Chamado isolado Beta',
        description: 'Teste de isolamento multi-tenant na Empresa Beta',
        category: 'Hardware',
        urgency: 'MEDIUM',
        sectorId: org2SectorId,
        shift: 'Comercial',
        equipmentId: eqRes.json().id,
      },
    });
    assert.equal(tRes.statusCode, 201);

    // Verificar que Empresa Beta vê somente seus próprios tickets e usuários
    const org2TicketsRes = await app.inject({
      method: 'GET',
      url: '/tickets',
      headers: { authorization: `Bearer ${org2Token}` },
    });
    assert.equal(org2TicketsRes.statusCode, 200);
    const org2Tickets = org2TicketsRes.json() as Array<{ id: number; title: string }>;
    assert.equal(org2Tickets.length, 1);
    assert.equal(org2Tickets[0].title, 'Chamado isolado Beta');

    const org2UsersRes = await app.inject({
      method: 'GET',
      url: '/users',
      headers: { authorization: `Bearer ${org2Token}` },
    });
    assert.equal(org2UsersRes.statusCode, 200);
    assert.equal(org2UsersRes.json().length, 1);

    // Tentar acessar ticket da Empresa 1 usando token da Empresa 2 -> 404
    const org1TicketsRes = await app.inject({
      method: 'GET',
      url: '/tickets',
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const org1TicketId = (org1TicketsRes.json() as Array<{ id: number }>)[0].id;

    const crossTenantRes = await app.inject({
      method: 'GET',
      url: `/tickets/${org1TicketId}`,
      headers: { authorization: `Bearer ${org2Token}` },
    });
    assert.equal(crossTenantRes.statusCode, 404);
  });

  it('10. Onboarding (PATCH /organization) e Importação CSV em Lote', async () => {
    const patchOrg = await app.inject({
      method: 'PATCH',
      url: '/organization',
      headers: { authorization: `Bearer ${org2Token}` },
      payload: {
        preventiveThreshold: 3,
        defaultTheme: 'teal',
        onboardingDone: true,
      },
    });
    assert.equal(patchOrg.statusCode, 200);
    assert.equal(patchOrg.json().preventiveThreshold, 3);
    assert.equal(patchOrg.json().onboardingDone, true);

    const importRes = await app.inject({
      method: 'POST',
      url: '/equipments/import',
      headers: { authorization: `Bearer ${org2Token}` },
      payload: {
        items: [
          {
            assetCode: 'CPU-201',
            type: 'Desktop',
            model: 'Dell OptiPlex 3090',
            sectorName: 'Expedição',
          },
          {
            assetCode: 'IMP-202',
            type: 'Impressora',
            model: 'Zebra ZT230',
            sectorName: 'TI',
          },
          {
            assetCode: 'CPU-201',
            type: 'Desktop',
            model: 'Duplicado',
            sectorName: 'Expedição',
          },
        ],
      },
    });
    assert.equal(importRes.statusCode, 201);
    const body = importRes.json();
    assert.equal(body.created, 2);
    assert.equal(body.skipped, 1);
  });

  it('11. LGPD: Anonimização irreversível de usuário e Trilha de Auditoria', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/users',
      headers: { authorization: `Bearer ${org2Token}` },
      payload: {
        name: 'Ex Colaborador Beta',
        email: 'excolaborador@beta.local',
        password: 'password123',
        role: 'USER',
        shift: '1º Turno',
        sectorId: org2SectorId,
      },
    });
    assert.equal(createRes.statusCode, 201);
    const targetId = createRes.json().id as number;

    const anonRes = await app.inject({
      method: 'POST',
      url: `/users/${targetId}/anonymize`,
      headers: { authorization: `Bearer ${org2Token}` },
    });
    assert.equal(anonRes.statusCode, 200);
    const anonUser = anonRes.json();
    assert.match(anonUser.name, /^Usuário Anonimizado/);
    assert.match(anonUser.email, /@anonymized\.local$/);
    assert.equal(anonUser.active, false);

    const blockedLogin = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'excolaborador@beta.local', password: 'password123' },
    });
    assert.equal(blockedLogin.statusCode, 401);

    const auditRes = await app.inject({
      method: 'GET',
      url: '/audit-logs',
      headers: { authorization: `Bearer ${org2Token}` },
    });
    assert.equal(auditRes.statusCode, 200);
    const actions = (auditRes.json() as Array<{ action: string }>).map((a) => a.action);
    assert.ok(actions.includes('USER_ANONYMIZED'));
    assert.ok(actions.includes('EQUIPMENTS_IMPORTED'));
  });

  it('12. Chat Emergencial disponível para Técnico acima da cor verde (Média, Alta e Crítica)', async () => {
    const createByUrgency = async (urgency: 'NONE' | 'MEDIUM' | 'HIGH') => {
      const res = await app.inject({
        method: 'POST',
        url: '/tickets',
        headers: { authorization: `Bearer ${userToken}` },
        payload: {
          title: `Chamado chat ${urgency}`,
          description: `Teste de chat emergencial na urgência ${urgency}`,
          category: 'Software',
          urgency,
          sectorId: prodSectorId,
          shift: '1º Turno',
        },
      });
      assert.equal(res.statusCode, 201);
      return res.json().id as number;
    };

    const noneId = await createByUrgency('NONE');
    const mediumId = await createByUrgency('MEDIUM');
    const highId = await createByUrgency('HIGH');

    const chatNoneBlocked = await app.inject({
      method: 'POST',
      url: `/tickets/${noneId}/chat`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: { message: 'Não permitido em NONE' },
    });
    assert.equal(chatNoneBlocked.statusCode, 400);

    // Em MEDIUM/HIGH, colaborador não inicia antes da equipe de TI
    const userStartMediumDenied = await app.inject({
      method: 'POST',
      url: `/tickets/${mediumId}/chat`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { message: 'Tentando iniciar em MEDIUM' },
    });
    assert.equal(userStartMediumDenied.statusCode, 403);

    // Técnico pode iniciar em MEDIUM e HIGH (acima da cor verde)
    const techStartMedium = await app.inject({
      method: 'POST',
      url: `/tickets/${mediumId}/chat`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: { message: 'Iniciando contato emergencial em urgência Média.' },
    });
    assert.equal(techStartMedium.statusCode, 201);

    const techStartHigh = await app.inject({
      method: 'POST',
      url: `/tickets/${highId}/chat`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: { message: 'Iniciando contato emergencial em urgência Alta.' },
    });
    assert.equal(techStartHigh.statusCode, 201);

    // Após o técnico iniciar em MEDIUM, colaborador pode responder
    const userReplyMedium = await app.inject({
      method: 'POST',
      url: `/tickets/${mediumId}/chat`,
      headers: { authorization: `Bearer ${userToken}` },
      payload: { message: 'Obrigado, aguardando retorno.' },
    });
    assert.equal(userReplyMedium.statusCode, 201);
  });

  it('13. Ativação/desativação de equipamento e custos de manutenção (ignorando valores não informados)', async () => {
    const eqRes = await app.inject({
      method: 'POST',
      url: '/equipments',
      headers: { authorization: `Bearer ${supervisorToken}` },
      payload: {
        assetCode: 'CPU-COST-1',
        type: 'Desktop',
        model: 'Dell OptiPlex Cost Test',
        sectorId: prodSectorId,
      },
    });
    assert.equal(eqRes.statusCode, 201);
    const eqId = eqRes.json().id as number;

    const ticketARes = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        title: 'Troca de fonte com custo informado',
        description: 'Fonte queimada substituída pela TI',
        category: 'Hardware',
        urgency: 'HIGH',
        sectorId: prodSectorId,
        shift: '1º Turno',
        equipmentId: eqId,
      },
    });
    assert.equal(ticketARes.statusCode, 201);
    const ticketAId = ticketARes.json().id as number;

    const ticketBRes = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        title: 'Limpeza sem custo informado',
        description: 'Ajuste simples sem reposição de peça',
        category: 'Hardware',
        urgency: 'LOW',
        sectorId: prodSectorId,
        shift: '1º Turno',
        equipmentId: eqId,
      },
    });
    assert.equal(ticketBRes.statusCode, 201);
    const ticketBId = ticketBRes.json().id as number;

    // Técnico finaliza A com custo 250.5 e B sem valor (null)
    const closeARes = await app.inject({
      method: 'PATCH',
      url: `/tickets/${ticketAId}/status`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: {
        status: 'CLOSED',
        note: 'Fonte substituída',
        maintenanceCost: 250.5,
      },
    });
    assert.equal(closeARes.statusCode, 200);
    assert.equal(closeARes.json().maintenanceCost, 250.5);

    const closeBRes = await app.inject({
      method: 'PATCH',
      url: `/tickets/${ticketBId}/status`,
      headers: { authorization: `Bearer ${techToken}` },
      payload: {
        status: 'CLOSED',
        note: 'Limpeza concluída sem custo',
        maintenanceCost: null,
      },
    });
    assert.equal(closeBRes.statusCode, 200);
    assert.equal(closeBRes.json().maintenanceCost, null);

    // Histórico do equipamento via Supervisor inclui resumo de custo ignorando o chamado sem valor
    const histRes = await app.inject({
      method: 'GET',
      url: `/equipments/${eqId}/history`,
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(histRes.statusCode, 200);
    const hist = histRes.json();
    assert.equal(hist.costSummary.totalCost, 250.5);
    assert.equal(hist.costSummary.averageCost, 250.5);
    assert.equal(hist.costSummary.pricedCount, 1);
    assert.equal(hist.costSummary.uninformedCount, 1);
    assert.equal(hist.costSummary.monthly.length, 1);
    assert.equal(hist.costSummary.annual.length, 1);

    // Relatório de custos filtrado por setor (deve ignorar chamado B na média!)
    const costsRes = await app.inject({
      method: 'GET',
      url: `/reports/costs?days=30&sectorId=${prodSectorId}`,
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(costsRes.statusCode, 200);
    const costs = costsRes.json();
    assert.equal(costs.totalCost, 250.5);
    assert.equal(costs.averageCost, 250.5);
    assert.equal(costs.pricedTicketsCount, 1);
    assert.ok(costs.uninformedTicketsCount >= 1);
    const catEq = (costs.equipmentsCatalog as Array<{ id: number; totalCost: number; monthly: unknown[] }>).find(
      (e) => e.id === eqId
    );
    assert.ok(catEq);
    assert.equal(catEq.totalCost, 250.5);
    assert.equal(catEq.monthly.length, 1);

    // Filtro por urgência HIGH encontra o valor; urgência LOW não traz valor
    const costsHigh = await app.inject({
      method: 'GET',
      url: `/reports/costs?days=30&sectorId=${prodSectorId}&urgency=HIGH`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(costsHigh.statusCode, 200);
    assert.equal(costsHigh.json().totalCost, 250.5);

    const costsLow = await app.inject({
      method: 'GET',
      url: `/reports/costs?days=30&sectorId=${prodSectorId}&urgency=LOW`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(costsLow.statusCode, 200);
    assert.equal(costsLow.json().totalCost, 0);
    assert.equal(costsLow.json().averageCost, null);
    assert.equal(costsLow.json().pricedTicketsCount, 0);

    // CSV inclui coluna de custo com 250.50 para o chamado A
    const csvRes = await app.inject({
      method: 'GET',
      url: '/reports/export.csv?days=30',
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(csvRes.statusCode, 200);
    assert.match(csvRes.body, /Custo Manutencao \(R\$\)/);
    assert.match(csvRes.body, /250\.50/);

    // Supervisor desativa equipamento -> ocultado do Técnico e bloqueado para novos chamados
    const retireRes = await app.inject({
      method: 'PATCH',
      url: `/equipments/${eqId}`,
      headers: { authorization: `Bearer ${supervisorToken}` },
      payload: { status: 'RETIRED' },
    });
    assert.equal(retireRes.statusCode, 200);
    assert.equal(retireRes.json().status, 'RETIRED');

    const techEqList = await app.inject({
      method: 'GET',
      url: '/equipments',
      headers: { authorization: `Bearer ${techToken}` },
    });
    assert.equal(techEqList.statusCode, 200);
    assert.ok(!(techEqList.json() as Array<{ id: number }>).some((e) => e.id === eqId));

    const supEqList = await app.inject({
      method: 'GET',
      url: '/equipments',
      headers: { authorization: `Bearer ${supervisorToken}` },
    });
    assert.equal(supEqList.statusCode, 200);
    assert.ok((supEqList.json() as Array<{ id: number; status: string }>).some((e) => e.id === eqId && e.status === 'RETIRED'));

    const openRetiredRes = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        title: 'Tentativa em equipamento desativado',
        description: 'Deve ser bloqueada pela API',
        category: 'Hardware',
        urgency: 'LOW',
        sectorId: prodSectorId,
        shift: '1º Turno',
        equipmentId: eqId,
      },
    });
    assert.equal(openRetiredRes.statusCode, 400);

    // Supervisor reativa equipamento -> volta a aceitar chamados
    const reactivateRes = await app.inject({
      method: 'PATCH',
      url: `/equipments/${eqId}`,
      headers: { authorization: `Bearer ${supervisorToken}` },
      payload: { status: 'ACTIVE' },
    });
    assert.equal(reactivateRes.statusCode, 200);
    assert.equal(reactivateRes.json().status, 'ACTIVE');

    const reopenActiveRes = await app.inject({
      method: 'POST',
      url: '/tickets',
      headers: { authorization: `Bearer ${userToken}` },
      payload: {
        title: 'Chamado após reativação',
        description: 'Equipamento reativado aceita chamados normalmente',
        category: 'Hardware',
        urgency: 'LOW',
        sectorId: prodSectorId,
        shift: '1º Turno',
        equipmentId: eqId,
      },
    });
    assert.equal(reopenActiveRes.statusCode, 201);
  });
});
