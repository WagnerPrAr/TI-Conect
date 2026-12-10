import type { SlaState, SlaStatus } from '../components/SlaBadge';

export const DEMO_STORAGE_KEY = 'ti-conect:demo-db-v2';

interface DemoOrg {
  id: number;
  name: string;
  slug: string;
  plan: string;
  defaultTheme: string;
  preventiveThreshold: number;
  onboardingDone: boolean;
}

interface DemoSector {
  id: number;
  name: string;
  organizationId: number;
}

interface DemoUser {
  id: number;
  name: string;
  email: string;
  password: string;
  role: 'USER' | 'TECH' | 'SUPERVISOR' | 'ADMIN';
  shift: string;
  active: boolean;
  organizationId: number;
  sectorId: number | null;
}

interface DemoEquipment {
  id: number;
  assetCode: string;
  type: string;
  model: string;
  status: 'ACTIVE' | 'MAINTENANCE' | 'RETIRED';
  organizationId: number;
  sectorId: number;
}

interface DemoTicketLog {
  id: number;
  ticketId: number;
  authorId: number;
  oldStatus: string | null;
  newStatus: string | null;
  note: string;
  createdAt: string;
}

interface DemoChatMessage {
  id: number;
  ticketId: number;
  senderId: number;
  message: string;
  createdAt: string;
}

interface DemoTicket {
  id: number;
  protocol: string;
  title: string;
  description: string;
  category: string;
  shift: string;
  urgency: 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'ANALYZING' | 'IN_PROGRESS' | 'WAITING_RESOURCE' | 'CLOSED' | 'CANCELED';
  attachmentPath: string | null;
  organizationId: number;
  requesterId: number;
  technicianId: number | null;
  equipmentId: number | null;
  sectorId: number;
  triageAnswers: Record<string, boolean> | null;
  createdAt: string;
  closedAt: string | null;
  firstResponseAt: string | null;
  slaDueAt: string;
  maintenanceCost: number | null;
}

interface DemoTriage {
  id: number;
  organizationId: number;
  resolvedAtTriage: boolean;
  createdAt: string;
}

interface DemoAlert {
  id: number;
  organizationId: number;
  equipmentId: number;
  incidentCount: number;
  reason: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  createdAt: string;
}

interface DemoArticle {
  id: number;
  organizationId: number;
  title: string;
  category: string;
  summary: string;
  steps: string;
  published: boolean;
  updatedAt: string;
}

interface DemoAuditLog {
  id: number;
  organizationId: number;
  actorId: number | null;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string | null;
  createdAt: string;
}

interface DemoDb {
  nextId: number;
  organizations: DemoOrg[];
  sectors: DemoSector[];
  users: DemoUser[];
  equipments: DemoEquipment[];
  tickets: DemoTicket[];
  logs: DemoTicketLog[];
  chatMessages: DemoChatMessage[];
  triages: DemoTriage[];
  alerts: DemoAlert[];
  articles: DemoArticle[];
  auditLogs: DemoAuditLog[];
}

const SLA_POLICY_MINUTES: Record<string, { firstResponse: number; resolution: number }> = {
  CRITICAL: { firstResponse: 15, resolution: 120 },
  HIGH: { firstResponse: 60, resolution: 480 },
  MEDIUM: { firstResponse: 240, resolution: 1440 },
  LOW: { firstResponse: 480, resolution: 2880 },
  NONE: { firstResponse: 1440, resolution: 4320 },
};

const URGENCY_WEIGHT: Record<string, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  NONE: 1,
};

const CHAT_ELIGIBLE_URGENCIES = new Set(['MEDIUM', 'HIGH', 'CRITICAL']);

const MONTH_NAMES_PT = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

const URGENCY_LABELS_LIST = [
  { level: 'CRITICAL', label: 'Crítica' },
  { level: 'HIGH', label: 'Alta' },
  { level: 'MEDIUM', label: 'Média' },
  { level: 'LOW', label: 'Baixa' },
  { level: 'NONE', label: 'Sem urgência' },
];

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function isPricedCost(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function getTicketCostDate(t: { createdAt: string; closedAt: string | null }): Date {
  return new Date(t.closedAt ?? t.createdAt);
}

function groupTicketsCostByPeriod(tickets: Array<{ maintenanceCost: number; refDate: Date }>) {
  const monthlyMap = new Map<string, { year: string; label: string; totalCost: number; count: number }>();
  const annualMap = new Map<string, { year: string; label: string; totalCost: number; count: number }>();

  for (const t of tickets) {
    const yearNum = t.refDate.getUTCFullYear();
    const monthNum = t.refDate.getUTCMonth() + 1;
    const yearStr = String(yearNum);
    const monthKey = `${yearStr}-${String(monthNum).padStart(2, '0')}`;
    const monthLabel = `${MONTH_NAMES_PT[monthNum - 1]}/${yearStr}`;

    const mCur = monthlyMap.get(monthKey) ?? {
      year: yearStr,
      label: monthLabel,
      totalCost: 0,
      count: 0,
    };
    mCur.totalCost = roundCurrency(mCur.totalCost + t.maintenanceCost);
    mCur.count += 1;
    monthlyMap.set(monthKey, mCur);

    const aCur = annualMap.get(yearStr) ?? {
      year: yearStr,
      label: yearStr,
      totalCost: 0,
      count: 0,
    };
    aCur.totalCost = roundCurrency(aCur.totalCost + t.maintenanceCost);
    aCur.count += 1;
    annualMap.set(yearStr, aCur);
  }

  const monthly = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      key,
      label: v.label,
      year: v.year,
      totalCost: v.totalCost,
      count: v.count,
      avgCost: roundCurrency(v.totalCost / v.count),
    }));

  const annual = Array.from(annualMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => ({
      key,
      label: v.label,
      year: v.year,
      totalCost: v.totalCost,
      count: v.count,
      avgCost: roundCurrency(v.totalCost / v.count),
    }));

  return { monthly, annual };
}

function buildDemoEquipmentCostBreakdown(tickets: DemoTicket[]) {
  const nonCanceled = tickets.filter((t) => t.status !== 'CANCELED');
  const priced = nonCanceled
    .filter((t) => isPricedCost(t.maintenanceCost))
    .map((t) => ({
      maintenanceCost: t.maintenanceCost as number,
      refDate: getTicketCostDate(t),
    }));

  const uninformedCount = nonCanceled.filter(
    (t) => t.status === 'CLOSED' && !isPricedCost(t.maintenanceCost)
  ).length;

  const totalCost = roundCurrency(priced.reduce((sum, t) => sum + t.maintenanceCost, 0));
  const pricedCount = priced.length;
  const averageCost = pricedCount > 0 ? roundCurrency(totalCost / pricedCount) : null;
  const { monthly, annual } = groupTicketsCostByPeriod(priced);

  return { totalCost, averageCost, pricedCount, uninformedCount, monthly, annual };
}

function computeSlaDueAt(urgency: string, createdAt: Date): Date {
  const policy = SLA_POLICY_MINUTES[urgency] ?? SLA_POLICY_MINUTES.MEDIUM;
  return new Date(createdAt.getTime() + policy.resolution * 60_000);
}

function computeSlaState(ticket: DemoTicket): SlaState {
  const policy = SLA_POLICY_MINUTES[ticket.urgency] ?? SLA_POLICY_MINUTES.MEDIUM;
  const due = new Date(ticket.slaDueAt);
  const now = new Date();

  if (ticket.status === 'CANCELED') {
    return {
      dueAt: due.toISOString(),
      targetMinutes: policy.resolution,
      firstResponseTargetMinutes: policy.firstResponse,
      remainingMinutes: 0,
      status: 'CANCELED',
    };
  }

  if (ticket.status === 'CLOSED') {
    const ref = ticket.closedAt ? new Date(ticket.closedAt) : now;
    const remainingMinutes = Math.round((due.getTime() - ref.getTime()) / 60_000);
    return {
      dueAt: due.toISOString(),
      targetMinutes: policy.resolution,
      firstResponseTargetMinutes: policy.firstResponse,
      remainingMinutes,
      status: remainingMinutes >= 0 ? 'MET' : 'BREACHED',
    };
  }

  const remainingMinutes = Math.round((due.getTime() - now.getTime()) / 60_000);
  let status: SlaStatus = 'ON_TRACK';
  if (remainingMinutes < 0) status = 'BREACHED';
  else if (remainingMinutes <= Math.ceil(policy.resolution * 0.25)) status = 'AT_RISK';

  return {
    dueAt: due.toISOString(),
    targetMinutes: policy.resolution,
    firstResponseTargetMinutes: policy.firstResponse,
    remainingMinutes,
    status,
  };
}

function createInitialDb(): DemoDb {
  const now = Date.now();
  const isoAgo = (mins: number) => new Date(now - mins * 60_000).toISOString();
  const daysAgoIso = (days: number) => new Date(now - days * 24 * 3_600_000).toISOString();
  const isoAhead = (hours: number) => new Date(now + hours * 3_600_000).toISOString();

  return {
    nextId: 100,
    organizations: [
      {
        id: 1,
        name: 'SENAI Tech Demo',
        slug: 'senai-demo',
        plan: 'PRO',
        defaultTheme: 'indigo',
        preventiveThreshold: 5,
        onboardingDone: true,
      },
    ],
    sectors: [
      { id: 1, name: 'Produção', organizationId: 1 },
      { id: 2, name: 'Logística', organizationId: 1 },
      { id: 3, name: 'Administrativo', organizationId: 1 },
      { id: 4, name: 'Laboratório', organizationId: 1 },
      { id: 5, name: 'TI', organizationId: 1 },
    ],
    users: [
      {
        id: 1,
        name: 'Carlos Mendes',
        email: 'carlos@ticonect.local',
        password: '123456',
        role: 'USER',
        shift: '1º Turno',
        active: true,
        organizationId: 1,
        sectorId: 1,
      },
      {
        id: 2,
        name: 'Rafael Duarte',
        email: 'tecnico@ticonect.local',
        password: '123456',
        role: 'TECH',
        shift: 'Comercial',
        active: true,
        organizationId: 1,
        sectorId: 5,
      },
      {
        id: 3,
        name: 'Ana Paula',
        email: 'supervisor@ticonect.local',
        password: '123456',
        role: 'SUPERVISOR',
        shift: '1º Turno',
        active: true,
        organizationId: 1,
        sectorId: 2,
      },
      {
        id: 4,
        name: 'Wagner Araújo',
        email: 'gestor@ticonect.local',
        password: '123456',
        role: 'ADMIN',
        shift: 'Comercial',
        active: true,
        organizationId: 1,
        sectorId: 5,
      },
    ],
    equipments: [
      { id: 1, assetCode: 'SRV-001', type: 'Servidor', model: 'Dell PowerEdge T150', status: 'ACTIVE', organizationId: 1, sectorId: 5 },
      { id: 2, assetCode: 'IMP-002', type: 'Impressora', model: 'Zebra ZT230 Etiquetas', status: 'ACTIVE', organizationId: 1, sectorId: 2 },
      { id: 3, assetCode: 'CPU-014', type: 'Desktop', model: 'Lenovo ThinkCentre M70q', status: 'ACTIVE', organizationId: 1, sectorId: 1 },
      { id: 4, assetCode: 'MON-008', type: 'Monitor', model: 'Dell P2422H 24"', status: 'ACTIVE', organizationId: 1, sectorId: 4 },
      { id: 5, assetCode: 'ROT-004', type: 'Roteador', model: 'Ubiquiti UniFi U6', status: 'ACTIVE', organizationId: 1, sectorId: 3 },
    ],
    tickets: [
      {
        id: 1,
        protocol: 'TC-0482',
        title: 'Queda de rede no Galpão B',
        description: 'Sem conexão com o sistema interno em todas as bancadas do Galpão B.',
        category: 'Rede / Internet',
        shift: '1º Turno',
        urgency: 'CRITICAL',
        status: 'IN_PROGRESS',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 1,
        technicianId: 2,
        equipmentId: 1,
        sectorId: 1,
        triageAnswers: { restarted: true, cables_checked: true, powered_on: true, has_error_message: true, affects_others: true },
        createdAt: isoAgo(25),
        closedAt: null,
        firstResponseAt: isoAgo(20),
        slaDueAt: isoAhead(1.6),
        maintenanceCost: null,
      },
      {
        id: 2,
        protocol: 'TC-0481',
        title: 'Impressora de etiquetas travando papel',
        description: 'A cada 5 etiquetas impressas o rolete trava e acende luz vermelha.',
        category: 'Impressora',
        shift: '1º Turno',
        urgency: 'HIGH',
        status: 'WAITING_RESOURCE',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 3,
        technicianId: 2,
        equipmentId: 2,
        sectorId: 2,
        triageAnswers: { restarted: true, cables_checked: true, powered_on: true, has_error_message: true, affects_others: false },
        createdAt: isoAgo(180),
        closedAt: null,
        firstResponseAt: isoAgo(160),
        slaDueAt: isoAhead(5),
        maintenanceCost: null,
      },
      {
        id: 3,
        protocol: 'TC-0479',
        title: 'Lentidão ao abrir apontamento de produção',
        description: 'Tela leva mais de 2 minutos para carregar após o login.',
        category: 'Software',
        shift: '1º Turno',
        urgency: 'MEDIUM',
        status: 'OPEN',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 1,
        technicianId: null,
        equipmentId: 3,
        sectorId: 1,
        triageAnswers: { restarted: true, cables_checked: true, powered_on: true, has_error_message: false, affects_others: false },
        createdAt: isoAgo(240),
        closedAt: null,
        firstResponseAt: null,
        slaDueAt: isoAhead(20),
        maintenanceCost: null,
      },
      {
        id: 4,
        protocol: 'TC-0468',
        title: 'Mouse sem resposta na estação 04',
        description: 'Troca de pilha não resolveu, cursor não se move.',
        category: 'Periférico',
        shift: '1º Turno',
        urgency: 'LOW',
        status: 'CLOSED',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 1,
        technicianId: 2,
        equipmentId: 3,
        sectorId: 1,
        triageAnswers: { restarted: false, cables_checked: true, powered_on: true, has_error_message: false, affects_others: false },
        createdAt: isoAgo(420),
        closedAt: isoAgo(360),
        firstResponseAt: isoAgo(405),
        slaDueAt: isoAhead(41),
        maintenanceCost: 85.0,
      },
      {
        id: 5,
        protocol: 'TC-0455',
        title: 'Troca de cabeça térmica da impressora Zebra',
        description: 'Falha recorrente na impressão de códigos de barras de expedição.',
        category: 'Impressora',
        shift: '1º Turno',
        urgency: 'HIGH',
        status: 'CLOSED',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 3,
        technicianId: 2,
        equipmentId: 2,
        sectorId: 2,
        triageAnswers: { restarted: true, cables_checked: true, powered_on: true, has_error_message: true, affects_others: false },
        createdAt: daysAgoIso(25),
        closedAt: daysAgoIso(24),
        firstResponseAt: daysAgoIso(25),
        slaDueAt: daysAgoIso(24),
        maintenanceCost: 420.5,
      },
      {
        id: 6,
        protocol: 'TC-0442',
        title: 'Substituição de fonte redundante do servidor',
        description: 'Alarme sonoro na fonte secundária do rack principal.',
        category: 'Hardware',
        shift: 'Comercial',
        urgency: 'CRITICAL',
        status: 'CLOSED',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 4,
        technicianId: 2,
        equipmentId: 1,
        sectorId: 5,
        triageAnswers: { restarted: false, cables_checked: true, powered_on: true, has_error_message: true, affects_others: true },
        createdAt: daysAgoIso(58),
        closedAt: daysAgoIso(57),
        firstResponseAt: daysAgoIso(58),
        slaDueAt: daysAgoIso(57),
        maintenanceCost: 680.0,
      },
      {
        id: 7,
        protocol: 'TC-0430',
        title: 'Substituição de injetor PoE do ponto de acesso',
        description: 'Oscilação de sinal Wi-Fi no setor Administrativo.',
        category: 'Rede / Internet',
        shift: 'Comercial',
        urgency: 'MEDIUM',
        status: 'CLOSED',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 4,
        technicianId: 2,
        equipmentId: 5,
        sectorId: 3,
        triageAnswers: { restarted: true, cables_checked: true, powered_on: true, has_error_message: false, affects_others: true },
        createdAt: daysAgoIso(95),
        closedAt: daysAgoIso(94),
        firstResponseAt: daysAgoIso(95),
        slaDueAt: daysAgoIso(94),
        maintenanceCost: 310.0,
      },
      {
        id: 8,
        protocol: 'TC-0418',
        title: 'Ajuste de brilho e cabo DisplayPort',
        description: 'Conector frouxo causando intermitência no monitor do laboratório.',
        category: 'Hardware',
        shift: '1º Turno',
        urgency: 'LOW',
        status: 'CLOSED',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 1,
        technicianId: 2,
        equipmentId: 4,
        sectorId: 4,
        triageAnswers: { restarted: false, cables_checked: true, powered_on: true, has_error_message: false, affects_others: false },
        createdAt: daysAgoIso(150),
        closedAt: daysAgoIso(149),
        firstResponseAt: daysAgoIso(150),
        slaDueAt: daysAgoIso(148),
        maintenanceCost: null,
      },
      {
        id: 9,
        protocol: 'TC-0395',
        title: 'Manutenção preventiva e troca de SSD RAID',
        description: 'Substituição programada de disco degradado no servidor.',
        category: 'Hardware',
        shift: 'Comercial',
        urgency: 'HIGH',
        status: 'CLOSED',
        attachmentPath: null,
        organizationId: 1,
        requesterId: 4,
        technicianId: 2,
        equipmentId: 1,
        sectorId: 5,
        triageAnswers: { restarted: false, cables_checked: true, powered_on: true, has_error_message: true, affects_others: false },
        createdAt: daysAgoIso(390),
        closedAt: daysAgoIso(389),
        firstResponseAt: daysAgoIso(390),
        slaDueAt: daysAgoIso(389),
        maintenanceCost: 540.0,
      },
    ],
    logs: [
      {
        id: 1,
        ticketId: 1,
        authorId: 1,
        oldStatus: null,
        newStatus: 'OPEN',
        note: 'Chamado aberto pela plataforma web após checklist de triagem.',
        createdAt: isoAgo(25),
      },
      {
        id: 2,
        ticketId: 1,
        authorId: 2,
        oldStatus: 'OPEN',
        newStatus: 'IN_PROGRESS',
        note: 'Switch principal sem resposta, equipe em verificação no Galpão B.',
        createdAt: isoAgo(20),
      },
    ],
    chatMessages: [
      {
        id: 1,
        ticketId: 1,
        senderId: 1,
        message: 'Todo o Galpão B está sem sistema desde as 15h20.',
        createdAt: isoAgo(22),
      },
      {
        id: 2,
        ticketId: 1,
        senderId: 2,
        message: 'Recebido! Já estamos verificando o link de fibra do rack B.',
        createdAt: isoAgo(19),
      },
    ],
    triages: [
      { id: 1, organizationId: 1, resolvedAtTriage: true, createdAt: isoAgo(300) },
      { id: 2, organizationId: 1, resolvedAtTriage: false, createdAt: isoAgo(25) },
    ],
    alerts: [],
    articles: [
      {
        id: 1,
        organizationId: 1,
        title: 'Impressora de etiquetas travando ou sem puxar papel',
        category: 'Impressora',
        summary: 'Verificações rápidas para destravar rolo de etiquetas e recalibrar o sensor.',
        steps:
          '1. Desligue a impressora na chave lateral e aguarde 10 segundos.\n2. Abra a tampa superior e verifique se há pedaço de etiqueta preso no rolete.\n3. Feche a tampa até ouvir o clique e pressione o botão FEED por 3 segundos para recalibrar.',
        published: true,
        updatedAt: isoAgo(500),
      },
      {
        id: 2,
        organizationId: 1,
        title: 'Sistema ERP ou tela de apontamento muito lenta',
        category: 'Software',
        summary: 'Como limpar cache do navegador e liberar memória sem perder seu login.',
        steps:
          '1. Feche abas não utilizadas no navegador.\n2. Pressione Ctrl+Shift+R para recarregar o sistema ignorando cache antigo.\n3. Se continuar lento para todo o setor, abra um chamado informando o horário.',
        published: true,
        updatedAt: isoAgo(480),
      },
      {
        id: 3,
        organizationId: 1,
        title: 'Sem acesso à internet ou rede interna no setor',
        category: 'Rede / Internet',
        summary: 'Checagem rápida de cabo de rede e impacto coletivo antes de acionar a TI.',
        steps:
          '1. Confira se o cabo azul/cinza de rede atrás do computador está encaixado com a luz acesa.\n2. Pergunte a um colega próximo se o sistema também caiu para ele.\n3. Se afetar mais de uma pessoa, abra chamado com urgência Crítica.',
        published: true,
        updatedAt: isoAgo(450),
      },
      {
        id: 4,
        organizationId: 1,
        title: 'Segundo monitor sem imagem ou resolução incorreta',
        category: 'Hardware',
        summary: 'Atalho rápido do Windows para reativar a segunda tela.',
        steps:
          '1. Confira se o cabo de força e o cabo HDMI/DisplayPort do monitor estão firmes.\n2. Pressione as teclas Windows + P e escolha "Estender".\n3. Caso a tela pisque e apague novamente, registre o chamado com o ID do monitor.',
        published: true,
        updatedAt: isoAgo(420),
      },
    ],
    auditLogs: [
      {
        id: 1,
        organizationId: 1,
        actorId: 4,
        actorEmail: 'gestor@ticonect.local',
        action: 'ORG_DEMO_INITIALIZED',
        targetType: 'Organization',
        targetId: '1',
        details: 'Ambiente de demonstração inicializado no navegador.',
        createdAt: isoAgo(600),
      },
    ],
  };
}

function loadDb(): DemoDb {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as DemoDb;
  } catch {
    // Fallback to initial seed
  }
  const initial = createInitialDb();
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveDb(db: DemoDb) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(db));
}

export function resetDemoDb() {
  localStorage.removeItem(DEMO_STORAGE_KEY);
  localStorage.removeItem('ti-conect:token');
  localStorage.removeItem('ti-conect:user');
  const fresh = createInitialDb();
  saveDb(fresh);
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function emitDemoEvent(type: string, detail: Record<string, unknown>) {
  window.dispatchEvent(new CustomEvent('ti-conect:demo-event', { detail: { type, ...detail } }));
}

function formatDuration(minutes: number): string {
  if (!minutes || minutes <= 0) return '—';
  const hrs = Math.floor(minutes / 60);
  const mins = Math.round(minutes % 60);
  if (hrs === 0) return `${mins}m`;
  return `${hrs}h ${String(mins).padStart(2, '0')}m`;
}

function toSlug(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || 'empresa';
}

function serializeUserForAuth(db: DemoDb, u: DemoUser) {
  const sector = db.sectors.find((s) => s.id === u.sectorId);
  const org = db.organizations.find((o) => o.id === u.organizationId)!;
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    shift: u.shift,
    sector: sector?.name ?? 'Sem setor',
    organizationId: org.id,
    organization: org,
  };
}

function getAuthUser(db: DemoDb, init?: RequestInit): DemoUser | null {
  const headers = new Headers(init?.headers);
  const auth = headers.get('Authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token.startsWith('demo-token:')) return null;
  const userId = Number(token.slice('demo-token:'.length));
  const user = db.users.find((u) => u.id === userId);
  if (!user || !user.active) return null;
  return user;
}

function parseBody(init?: RequestInit): Record<string, unknown> {
  if (!init?.body || typeof init.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

function buildTicketSummary(db: DemoDb, t: DemoTicket) {
  const sector = db.sectors.find((s) => s.id === t.sectorId) ?? { id: t.sectorId, name: 'Geral' };
  const equipment = t.equipmentId
    ? db.equipments.find((e) => e.id === t.equipmentId) ?? null
    : null;
  const requester = db.users.find((u) => u.id === t.requesterId);
  const technician = t.technicianId ? db.users.find((u) => u.id === t.technicianId) : null;

  return {
    ...t,
    sector,
    equipment,
    requester: {
      id: requester?.id ?? t.requesterId,
      name: requester?.name ?? 'Colaborador',
      shift: requester?.shift ?? t.shift,
    },
    technician: technician ? { id: technician.id, name: technician.name } : null,
    sla: computeSlaState(t),
  };
}

function buildTicketDetail(db: DemoDb, t: DemoTicket) {
  return {
    ...buildTicketSummary(db, t),
    triage: t.triageAnswers ? { answersJson: JSON.stringify(t.triageAnswers) } : null,
    logs: db.logs
      .filter((l) => l.ticketId === t.id)
      .map((l) => {
        const author = db.users.find((u) => u.id === l.authorId);
        return {
          ...l,
          author: { id: author?.id ?? l.authorId, name: author?.name ?? 'Sistema', role: author?.role ?? 'USER' },
        };
      }),
    chatMessages: db.chatMessages
      .filter((m) => m.ticketId === t.id)
      .map((m) => {
        const sender = db.users.find((u) => u.id === m.senderId);
        return {
          ...m,
          sender: { id: sender?.id ?? m.senderId, name: sender?.name ?? 'Usuário', role: sender?.role ?? 'USER' },
        };
      }),
  };
}

async function handleDemoRequest(pathWithQuery: string, init?: RequestInit): Promise<Response> {
  const url = new URL(pathWithQuery, 'https://demo.local');
  const path = url.pathname.replace(/^\/api/, '');
  const method = (init?.method ?? 'GET').toUpperCase();
  const db = loadDb();
  const body = parseBody(init);

  // Public auth endpoints
  if (method === 'POST' && path === '/auth/login') {
    const email = String(body.email ?? '').toLowerCase().trim();
    const password = String(body.password ?? '');
    const user = db.users.find((u) => u.email === email);
    if (!user || !user.active || user.password !== password) {
      return jsonResponse({ error: 'E-mail ou senha incorretos.' }, 401);
    }
    return jsonResponse({
      token: `demo-token:${user.id}`,
      user: serializeUserForAuth(db, user),
    });
  }

  if (method === 'POST' && path === '/auth/register-organization') {
    const organizationName = String(body.organizationName ?? '').trim();
    const adminName = String(body.adminName ?? '').trim();
    const email = String(body.email ?? '').toLowerCase().trim();
    const password = String(body.password ?? '');
    const plan = String(body.plan ?? 'STARTER');

    if (organizationName.length < 2 || adminName.length < 2 || password.length < 6) {
      return jsonResponse({ error: 'Preencha todos os campos corretamente.' }, 400);
    }
    if (db.users.some((u) => u.email === email)) {
      return jsonResponse({ error: 'Já existe uma conta cadastrada com este e-mail.' }, 409);
    }

    let slug = toSlug(organizationName);
    if (db.organizations.some((o) => o.slug === slug)) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const orgId = db.nextId++;
    const org: DemoOrg = {
      id: orgId,
      name: organizationName,
      slug,
      plan,
      defaultTheme: 'indigo',
      preventiveThreshold: 5,
      onboardingDone: false,
    };
    const tiSector: DemoSector = { id: db.nextId++, name: 'TI', organizationId: orgId };
    const adminUser: DemoUser = {
      id: db.nextId++,
      name: adminName,
      email,
      password,
      role: 'ADMIN',
      shift: 'Comercial',
      active: true,
      organizationId: orgId,
      sectorId: tiSector.id,
    };

    db.organizations.push(org);
    db.sectors.push(tiSector);
    db.users.push(adminUser);
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: orgId,
      actorId: adminUser.id,
      actorEmail: adminUser.email,
      action: 'ORG_REGISTERED',
      targetType: 'Organization',
      targetId: String(orgId),
      details: `Organização "${org.name}" (plano ${org.plan}) criada.`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    return jsonResponse(
      {
        token: `demo-token:${adminUser.id}`,
        user: serializeUserForAuth(db, adminUser),
      },
      201
    );
  }

  // Protected endpoints
  const user = getAuthUser(db, init);
  if (!user) {
    return jsonResponse({ error: 'Não autorizado. Faça login novamente.' }, 401);
  }

  if (method === 'GET' && path === '/auth/me') {
    return jsonResponse(serializeUserForAuth(db, user));
  }

  // Tickets
  if (method === 'GET' && path === '/tickets') {
    const visible = db.tickets.filter((t) => {
      if (t.organizationId !== user.organizationId) return false;
      if (user.role === 'USER') return t.requesterId === user.id;
      return true;
    });

    const sorted = [...visible].sort((a, b) => {
      const diff = (URGENCY_WEIGHT[b.urgency] ?? 0) - (URGENCY_WEIGHT[a.urgency] ?? 0);
      if (diff !== 0) return diff;
      return b.createdAt.localeCompare(a.createdAt);
    });
    return jsonResponse(sorted.map((t) => buildTicketSummary(db, t)));
  }

  const ticketDetailMatch = /^\/tickets\/(\d+)$/.exec(path);
  if (method === 'GET' && ticketDetailMatch) {
    const id = Number(ticketDetailMatch[1]);
    const t = db.tickets.find((x) => x.id === id && x.organizationId === user.organizationId);
    if (!t) return jsonResponse({ error: 'Chamado não encontrado.' }, 404);
    if (user.role === 'USER' && t.requesterId !== user.id) {
      return jsonResponse({ error: 'Acesso negado a este chamado.' }, 403);
    }
    return jsonResponse(buildTicketDetail(db, t));
  }

  if (method === 'POST' && path === '/triage/resolved') {
    const record: DemoTriage = {
      id: db.nextId++,
      organizationId: user.organizationId,
      resolvedAtTriage: true,
      createdAt: new Date().toISOString(),
    };
    db.triages.push(record);
    saveDb(db);
    return jsonResponse({ id: record.id, resolvedAtTriage: true }, 201);
  }

  if (method === 'POST' && path === '/tickets') {
    const title = String(body.title ?? '').trim();
    const description = String(body.description ?? '').trim();
    const category = String(body.category ?? 'Hardware').trim();
    const urgency = String(body.urgency ?? 'MEDIUM') as DemoTicket['urgency'];
    const sectorId = Number(body.sectorId);
    const shift = String(body.shift ?? user.shift);
    const equipmentId = body.equipmentId ? Number(body.equipmentId) : null;
    const attachmentPath = typeof body.attachmentDataUrl === 'string' ? body.attachmentDataUrl : null;
    const triageAnswers = (body.triageAnswers as Record<string, boolean> | undefined) ?? null;

    if (title.length < 4 || description.length < 8) {
      return jsonResponse({ error: 'Preencha título e descrição detalhada.' }, 400);
    }

    if (equipmentId) {
      const validEquipment = db.equipments.find(
        (e) => e.id === equipmentId && e.organizationId === user.organizationId
      );
      if (!validEquipment) {
        return jsonResponse({ error: 'Equipamento inválido para esta organização.' }, 400);
      }
      if (validEquipment.status === 'RETIRED') {
        return jsonResponse(
          { error: 'Este equipamento está desativado e não pode receber novos chamados.' },
          400
        );
      }
    }

    const orgTickets = db.tickets.filter((t) => t.organizationId === user.organizationId);
    let maxNum = 482;
    for (const row of orgTickets) {
      const m = /^TC-(\d+)$/.exec(row.protocol);
      if (m) maxNum = Math.max(maxNum, Number(m[1]));
    }
    const protocol = `TC-${String(maxNum + 1).padStart(4, '0')}`;
    const createdAt = new Date();
    const ticketId = db.nextId++;

    const ticket: DemoTicket = {
      id: ticketId,
      protocol,
      title,
      description,
      category,
      shift,
      urgency,
      status: 'OPEN',
      attachmentPath,
      organizationId: user.organizationId,
      requesterId: user.id,
      technicianId: null,
      equipmentId,
      sectorId,
      triageAnswers,
      createdAt: createdAt.toISOString(),
      closedAt: null,
      firstResponseAt: null,
      slaDueAt: computeSlaDueAt(urgency, createdAt).toISOString(),
      maintenanceCost: null,
    };
    db.tickets.push(ticket);

    if (triageAnswers) {
      db.triages.push({
        id: db.nextId++,
        organizationId: user.organizationId,
        resolvedAtTriage: false,
        createdAt: createdAt.toISOString(),
      });
    }

    db.logs.push({
      id: db.nextId++,
      ticketId,
      authorId: user.id,
      oldStatus: null,
      newStatus: 'OPEN',
      note: 'Chamado aberto pela plataforma web após checklist de triagem.',
      createdAt: createdAt.toISOString(),
    });

    let preventiveAlertCreated = false;
    if (equipmentId) {
      const org = db.organizations.find((o) => o.id === user.organizationId);
      const threshold = org?.preventiveThreshold ?? 5;
      const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const recentCount = db.tickets.filter(
        (t) =>
          t.organizationId === user.organizationId &&
          t.equipmentId === equipmentId &&
          new Date(t.createdAt).getTime() >= thirtyDaysAgo
      ).length;

      if (recentCount >= threshold) {
        const hasOpen = db.alerts.some(
          (a) =>
            a.organizationId === user.organizationId &&
            a.equipmentId === equipmentId &&
            a.status === 'OPEN'
        );
        if (!hasOpen) {
          const eq = db.equipments.find((e) => e.id === equipmentId);
          db.alerts.unshift({
            id: db.nextId++,
            organizationId: user.organizationId,
            equipmentId,
            incidentCount: recentCount,
            reason: `Equipamento atingiu ${recentCount} chamados nos últimos 30 dias.`,
            status: 'OPEN',
            createdAt: new Date().toISOString(),
          });
          preventiveAlertCreated = true;
          emitDemoEvent('alert:created', {
            equipmentId,
            assetCode: eq?.assetCode ?? '',
            incidentCount: recentCount,
          });
        }
      }
    }

    saveDb(db);
    emitDemoEvent('ticket:created', {
      ticketId,
      protocol,
      title,
      urgency,
      requesterId: user.id,
    });

    return jsonResponse({ ...buildTicketSummary(db, ticket), preventiveAlertCreated }, 201);
  }

  const ticketStatusMatch = /^\/tickets\/(\d+)\/status$/.exec(path);
  if (method === 'PATCH' && ticketStatusMatch) {
    const id = Number(ticketStatusMatch[1]);
    const t = db.tickets.find((x) => x.id === id && x.organizationId === user.organizationId);
    if (!t) return jsonResponse({ error: 'Chamado não encontrado.' }, 404);

    const canManageStatus = ['TECH', 'SUPERVISOR', 'ADMIN'].includes(user.role);
    const nextStatus = String(body.status) as DemoTicket['status'];
    const isRequesterCanceling =
      user.role === 'USER' && t.requesterId === user.id && t.status === 'OPEN' && nextStatus === 'CANCELED';

    if (!canManageStatus && !isRequesterCanceling) {
      return jsonResponse({ error: 'Sem permissão para alterar o status deste chamado.' }, 403);
    }

    let resolvedCost: number | null | undefined;
    if (canManageStatus && nextStatus === 'CLOSED' && body.maintenanceCost !== undefined) {
      if (body.maintenanceCost === null) {
        resolvedCost = null;
      } else if (typeof body.maintenanceCost === 'number' && Number.isFinite(body.maintenanceCost)) {
        if (body.maintenanceCost < 0 || body.maintenanceCost > 10_000_000) {
          return jsonResponse({ error: 'Custo de manutenção inválido.' }, 400);
        }
        resolvedCost = roundCurrency(body.maintenanceCost);
      } else {
        return jsonResponse({ error: 'Custo de manutenção inválido.' }, 400);
      }
    }

    const oldStatus = t.status;
    t.status = nextStatus;
    if (canManageStatus) {
      t.technicianId = user.id;
      if (!t.firstResponseAt) t.firstResponseAt = new Date().toISOString();
    }
    t.closedAt = nextStatus === 'CLOSED' || nextStatus === 'CANCELED' ? new Date().toISOString() : null;
    if (resolvedCost !== undefined) {
      t.maintenanceCost = resolvedCost;
    }

    const baseNote =
      String(body.note ?? '').trim() || `Status alterado de ${oldStatus} para ${nextStatus}.`;
    const fullNote =
      resolvedCost !== undefined && resolvedCost !== null
        ? `${baseNote} (Custo de manutenção: ${formatBrl(resolvedCost)})`
        : baseNote;

    db.logs.push({
      id: db.nextId++,
      ticketId: t.id,
      authorId: user.id,
      oldStatus,
      newStatus: nextStatus,
      note: fullNote,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    emitDemoEvent('ticket:updated', { ticketId: t.id, protocol: t.protocol, status: nextStatus });

    return jsonResponse(buildTicketDetail(db, t));
  }

  const ticketNoteMatch = /^\/tickets\/(\d+)\/notes$/.exec(path);
  if (method === 'POST' && ticketNoteMatch) {
    const id = Number(ticketNoteMatch[1]);
    const t = db.tickets.find((x) => x.id === id && x.organizationId === user.organizationId);
    if (!t) return jsonResponse({ error: 'Chamado não encontrado.' }, 404);
    if (['TECH', 'SUPERVISOR', 'ADMIN'].includes(user.role) && !t.firstResponseAt) {
      t.firstResponseAt = new Date().toISOString();
    }

    const log: DemoTicketLog = {
      id: db.nextId++,
      ticketId: t.id,
      authorId: user.id,
      oldStatus: null,
      newStatus: null,
      note: String(body.note ?? '').trim(),
      createdAt: new Date().toISOString(),
    };
    db.logs.push(log);
    saveDb(db);
    return jsonResponse({ ...log, author: { id: user.id, name: user.name, role: user.role } }, 201);
  }

  const ticketChatMatch = /^\/tickets\/(\d+)\/chat$/.exec(path);
  if (method === 'POST' && ticketChatMatch) {
    const id = Number(ticketChatMatch[1]);
    const t = db.tickets.find((x) => x.id === id && x.organizationId === user.organizationId);
    if (!t) return jsonResponse({ error: 'Chamado não encontrado.' }, 404);
    if (user.role === 'USER' && t.requesterId !== user.id) {
      return jsonResponse({ error: 'Acesso negado.' }, 403);
    }
    if (!CHAT_ELIGIBLE_URGENCIES.has(t.urgency)) {
      return jsonResponse(
        {
          error:
            'O Chat Emergencial está disponível apenas para chamados com urgência acima de Baixa (Média, Alta ou Crítica).',
        },
        400
      );
    }

    const existingMsgs = db.chatMessages.filter((m) => m.ticketId === t.id);
    if (user.role === 'USER' && t.urgency !== 'CRITICAL' && existingMsgs.length === 0) {
      return jsonResponse(
        { error: 'Em chamados de urgência Média ou Alta, o chat emergencial deve ser iniciado pela equipe de TI.' },
        403
      );
    }

    if (['TECH', 'SUPERVISOR', 'ADMIN'].includes(user.role) && !t.firstResponseAt) {
      t.firstResponseAt = new Date().toISOString();
    }

    const msg: DemoChatMessage = {
      id: db.nextId++,
      ticketId: t.id,
      senderId: user.id,
      message: String(body.message ?? '').trim(),
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(msg);
    saveDb(db);
    emitDemoEvent('chat:message', {
      ticketId: t.id,
      protocol: t.protocol,
      senderId: user.id,
      senderName: user.name,
      message: msg.message,
    });
    return jsonResponse({ ...msg, sender: { id: user.id, name: user.name, role: user.role } }, 201);
  }

  // Sectors & Equipments
  if (method === 'GET' && path === '/sectors') {
    const list = db.sectors
      .filter((s) => s.organizationId === user.organizationId)
      .sort((a, b) => a.name.localeCompare(b.name));
    return jsonResponse(list);
  }

  if (method === 'POST' && path === '/sectors') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const name = String(body.name ?? '').trim();
    if (name.length < 2) return jsonResponse({ error: 'Informe o nome do setor.' }, 400);
    if (db.sectors.some((s) => s.organizationId === user.organizationId && s.name.toLowerCase() === name.toLowerCase())) {
      return jsonResponse({ error: `O setor "${name}" já está cadastrado.` }, 409);
    }
    const sec: DemoSector = { id: db.nextId++, name, organizationId: user.organizationId };
    db.sectors.push(sec);
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'SECTOR_CREATED',
      targetType: 'Sector',
      targetId: String(sec.id),
      details: `Setor "${sec.name}" criado.`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse(sec, 201);
  }

  const sectorDelMatch = /^\/sectors\/(\d+)$/.exec(path);
  if (method === 'DELETE' && sectorDelMatch) {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const id = Number(sectorDelMatch[1]);
    const idx = db.sectors.findIndex((s) => s.id === id && s.organizationId === user.organizationId);
    if (idx === -1) return jsonResponse({ error: 'Setor não encontrado.' }, 404);
    const inUse =
      db.users.some((u) => u.sectorId === id) ||
      db.equipments.some((e) => e.sectorId === id) ||
      db.tickets.some((t) => t.sectorId === id);
    if (inUse) {
      return jsonResponse({ error: 'Setor em uso por usuários, equipamentos ou chamados.' }, 409);
    }
    const [removed] = db.sectors.splice(idx, 1);
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'SECTOR_DELETED',
      targetType: 'Sector',
      targetId: String(id),
      details: `Setor "${removed.name}" removido.`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse({ deleted: true });
  }

  if (method === 'GET' && path === '/equipments') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const canManageEquipments = user.role === 'SUPERVISOR' || user.role === 'ADMIN';

    if (!canManageEquipments) {
      const basic = db.equipments
        .filter((eq) => eq.organizationId === user.organizationId && eq.status !== 'RETIRED')
        .sort((a, b) => a.assetCode.localeCompare(b.assetCode))
        .map((eq) => ({
          id: eq.id,
          assetCode: eq.assetCode,
          type: eq.type,
          model: eq.model,
          status: eq.status,
          sectorId: eq.sectorId,
          sector: db.sectors.find((s) => s.id === eq.sectorId) ?? { id: eq.sectorId, name: 'Geral' },
        }));
      if (!q) return jsonResponse(basic);
      return jsonResponse(
        basic.filter((eq) => `${eq.assetCode} ${eq.type} ${eq.model} ${eq.sector.name}`.toLowerCase().includes(q))
      );
    }

    const org = db.organizations.find((o) => o.id === user.organizationId);
    const threshold = org?.preventiveThreshold ?? 5;
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const formatted = db.equipments
      .filter((eq) => eq.organizationId === user.organizationId)
      .sort((a, b) => a.assetCode.localeCompare(b.assetCode))
      .map((eq) => {
        const sector = db.sectors.find((s) => s.id === eq.sectorId) ?? { id: eq.sectorId, name: 'Geral' };
        const eqTickets = db.tickets.filter((t) => t.equipmentId === eq.id);
        const ticketsLast30d = eqTickets.filter((t) => new Date(t.createdAt).getTime() >= thirtyDaysAgo).length;
        const priced = eqTickets.filter((t) => t.status !== 'CANCELED' && isPricedCost(t.maintenanceCost));
        const totalMaintenanceCost = roundCurrency(
          priced.reduce((sum, t) => sum + (t.maintenanceCost as number), 0)
        );
        return {
          ...eq,
          sector,
          totalTickets: eqTickets.length,
          ticketsLast30d,
          needsPreventive: ticketsLast30d >= threshold,
          totalMaintenanceCost,
          pricedTicketsCount: priced.length,
        };
      });

    if (!q) return jsonResponse(formatted);
    return jsonResponse(
      formatted.filter((eq) => `${eq.assetCode} ${eq.type} ${eq.model} ${eq.sector.name}`.toLowerCase().includes(q))
    );
  }

  const eqHistoryMatch = /^\/equipments\/(\d+)\/history$/.exec(path);
  if (method === 'GET' && eqHistoryMatch) {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const id = Number(eqHistoryMatch[1]);
    const eq = db.equipments.find((e) => e.id === id && e.organizationId === user.organizationId);
    if (!eq) return jsonResponse({ error: 'Equipamento não encontrado.' }, 404);
    const org = db.organizations.find((o) => o.id === user.organizationId);
    const threshold = org?.preventiveThreshold ?? 5;
    const sector = db.sectors.find((s) => s.id === eq.sectorId) ?? { name: 'Geral' };
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const rawEqTickets = db.tickets
      .filter((t) => t.equipmentId === eq.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const eqTickets = rawEqTickets.map((t) => {
      const tech = t.technicianId ? db.users.find((u) => u.id === t.technicianId) : null;
      return {
        ...t,
        requester: { name: db.users.find((u) => u.id === t.requesterId)?.name ?? 'Colaborador' },
        technician: tech ? { id: tech.id, name: tech.name } : null,
      };
    });
    const ticketsLast30d = eqTickets.filter((t) => new Date(t.createdAt).getTime() >= thirtyDaysAgo).length;
    const costSummary = buildDemoEquipmentCostBreakdown(rawEqTickets);

    return jsonResponse({
      ...eq,
      sector,
      ticketsLast30d,
      needsPreventive: ticketsLast30d >= threshold,
      costSummary,
      tickets: eqTickets,
    });
  }

  if (method === 'POST' && path === '/equipments') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const assetCode = String(body.assetCode ?? '').trim().toUpperCase();
    const type = String(body.type ?? '').trim();
    const model = String(body.model ?? '').trim();
    const sectorId = Number(body.sectorId);
    if (assetCode.length < 3 || !type || !model) {
      return jsonResponse({ error: 'Dados do equipamento inválidos.' }, 400);
    }
    if (db.equipments.some((e) => e.organizationId === user.organizationId && e.assetCode === assetCode)) {
      return jsonResponse({ error: `Já existe um equipamento cadastrado com o ID ${assetCode}.` }, 409);
    }
    const eq: DemoEquipment = {
      id: db.nextId++,
      assetCode,
      type,
      model,
      status: 'ACTIVE',
      organizationId: user.organizationId,
      sectorId,
    };
    db.equipments.push(eq);
    const sector = db.sectors.find((s) => s.id === sectorId) ?? { id: sectorId, name: 'Geral' };
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'EQUIPMENT_CREATED',
      targetType: 'Equipment',
      targetId: String(eq.id),
      details: `Equipamento ${eq.assetCode} (${eq.type} · ${eq.model}) cadastrado no setor ${sector.name}.`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse(
      {
        ...eq,
        sector,
        totalTickets: 0,
        ticketsLast30d: 0,
        needsPreventive: false,
        totalMaintenanceCost: 0,
        pricedTicketsCount: 0,
      },
      201
    );
  }

  if (method === 'POST' && path === '/equipments/import') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const items = (body.items as Array<{ assetCode: string; type: string; model: string; sectorName: string }>) ?? [];
    let created = 0;
    let skipped = 0;

    for (const item of items) {
      const code = String(item.assetCode).trim().toUpperCase();
      let sec = db.sectors.find(
        (s) => s.organizationId === user.organizationId && s.name.toLowerCase() === item.sectorName.trim().toLowerCase()
      );
      if (!sec) {
        sec = { id: db.nextId++, name: item.sectorName.trim(), organizationId: user.organizationId };
        db.sectors.push(sec);
      }
      if (db.equipments.some((e) => e.organizationId === user.organizationId && e.assetCode === code)) {
        skipped++;
        continue;
      }
      db.equipments.push({
        id: db.nextId++,
        assetCode: code,
        type: item.type.trim(),
        model: item.model.trim(),
        status: 'ACTIVE',
        organizationId: user.organizationId,
        sectorId: sec.id,
      });
      created++;
    }

    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'EQUIPMENTS_IMPORTED',
      targetType: 'Equipment',
      targetId: null,
      details: `Importação CSV: ${created} criado(s), ${skipped} ignorado(s).`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse({ created, skipped, errors: [] }, 201);
  }

  const eqPatchMatch = /^\/equipments\/(\d+)$/.exec(path);
  if (method === 'PATCH' && eqPatchMatch) {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const id = Number(eqPatchMatch[1]);
    const eq = db.equipments.find((e) => e.id === id && e.organizationId === user.organizationId);
    if (!eq) return jsonResponse({ error: 'Equipamento não encontrado.' }, 404);

    if (typeof body.status === 'string') {
      if (!['ACTIVE', 'MAINTENANCE', 'RETIRED'].includes(body.status)) {
        return jsonResponse({ error: 'Status de equipamento inválido.' }, 400);
      }
      eq.status = body.status as DemoEquipment['status'];
    }
    if (body.sectorId !== undefined) {
      const validSector = db.sectors.find(
        (s) => s.id === Number(body.sectorId) && s.organizationId === user.organizationId
      );
      if (!validSector) return jsonResponse({ error: 'Setor inválido.' }, 400);
      eq.sectorId = validSector.id;
    }
    if (typeof body.model === 'string' && body.model.trim().length >= 2) {
      eq.model = body.model.trim();
    }

    const sector = db.sectors.find((s) => s.id === eq.sectorId) ?? { id: eq.sectorId, name: 'Geral' };
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'EQUIPMENT_UPDATED',
      targetType: 'Equipment',
      targetId: String(eq.id),
      details: `Equipamento ${eq.assetCode} atualizado (status=${eq.status}, setor=${sector.name}).`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse({ ...eq, sector });
  }

  // Reports & Alerts
  if (method === 'GET' && path === '/reports/summary') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 30, 1), 365);
    const sinceMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const tickets = db.tickets.filter(
      (t) => t.organizationId === user.organizationId && new Date(t.createdAt).getTime() >= sinceMs
    );
    const triages = db.triages.filter(
      (tr) => tr.organizationId === user.organizationId && new Date(tr.createdAt).getTime() >= sinceMs
    );

    let closed = 0;
    let pending = 0;
    let canceled = 0;
    const durations: number[] = [];
    const sectorMap = new Map<string, number>();
    const eqMap = new Map<string, { assetCode: string; model: string; sector: string; count: number }>();
    const urgMap: Record<string, number> = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, NONE: 0 };
    const techMap = new Map<string, { name: string; total: number; closed: number }>();
    let met = 0;
    let breached = 0;
    let atRisk = 0;
    let onTrack = 0;

    let totalCost = 0;
    let pricedCount = 0;
    let uninformedCount = 0;

    for (const t of tickets) {
      if (t.status === 'CLOSED') {
        closed++;
        if (t.closedAt) {
          const diff = (new Date(t.closedAt).getTime() - new Date(t.createdAt).getTime()) / 60_000;
          if (diff >= 0) durations.push(diff);
        }
      } else if (t.status === 'CANCELED') {
        canceled++;
      } else {
        pending++;
      }

      if (t.status !== 'CANCELED') {
        if (isPricedCost(t.maintenanceCost)) {
          totalCost += t.maintenanceCost;
          pricedCount += 1;
        } else if (t.status === 'CLOSED') {
          uninformedCount += 1;
        }
      }

      const sla = computeSlaState(t);
      if (sla.status === 'MET') met++;
      else if (sla.status === 'BREACHED') breached++;
      else if (sla.status === 'AT_RISK') atRisk++;
      else if (sla.status === 'ON_TRACK') onTrack++;

      const secName = db.sectors.find((s) => s.id === t.sectorId)?.name ?? 'Geral';
      sectorMap.set(secName, (sectorMap.get(secName) ?? 0) + 1);
      urgMap[t.urgency] = (urgMap[t.urgency] ?? 0) + 1;

      if (t.equipmentId) {
        const eq = db.equipments.find((e) => e.id === t.equipmentId);
        if (eq) {
          const cur = eqMap.get(eq.assetCode) ?? {
            assetCode: eq.assetCode,
            model: `${eq.type} · ${eq.model}`,
            sector: secName,
            count: 0,
          };
          cur.count++;
          eqMap.set(eq.assetCode, cur);
        }
      }

      const techName = t.technicianId
        ? db.users.find((u) => u.id === t.technicianId)?.name ?? 'Técnico'
        : 'Não atribuído';
      const techCur = techMap.get(techName) ?? { name: techName, total: 0, closed: 0 };
      techCur.total++;
      if (t.status === 'CLOSED') techCur.closed++;
      techMap.set(techName, techCur);
    }

    const avgResolutionMinutes =
      durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0;
    const resolvedAtTriage = triages.filter((tr) => tr.resolvedAtTriage).length;
    const totalTriages = triages.length;
    const retentionRate = totalTriages > 0 ? Math.round((resolvedAtTriage / totalTriages) * 100) : 0;
    const totalSla = met + breached + atRisk + onTrack;
    const complianceRate = totalSla > 0 ? Math.round(((totalSla - breached) / totalSla) * 100) : 100;
    const roundedTotalCost = roundCurrency(totalCost);

    const preventiveAlerts = db.alerts
      .filter((a) => a.organizationId === user.organizationId)
      .map((a) => {
        const eq = db.equipments.find((e) => e.id === a.equipmentId)!;
        const sec = db.sectors.find((s) => s.id === eq?.sectorId) ?? { name: 'Geral' };
        return { ...a, equipment: { ...eq, sector: sec } };
      });

    return jsonResponse({
      periodDays: days,
      totalTickets: tickets.length,
      statusBreakdown: { closed, pending, canceled },
      avgResolutionMinutes: Math.round(avgResolutionMinutes),
      avgResolutionFormatted: formatDuration(avgResolutionMinutes),
      triageStats: { resolvedAtTriage, totalTriages, retentionRate },
      slaStats: { met, breached, atRisk, onTrack, complianceRate },
      costStats: {
        totalCost: roundedTotalCost,
        averageCost: pricedCount > 0 ? roundCurrency(roundedTotalCost / pricedCount) : null,
        pricedCount,
        uninformedCount,
      },
      bySector: Array.from(sectorMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      byUrgency: [
        { level: 'CRITICAL', label: 'Crítica', count: urgMap.CRITICAL },
        { level: 'HIGH', label: 'Alta', count: urgMap.HIGH },
        { level: 'MEDIUM', label: 'Média', count: urgMap.MEDIUM },
        { level: 'LOW', label: 'Baixa', count: urgMap.LOW },
        { level: 'NONE', label: 'Sem urgência', count: urgMap.NONE },
      ],
      byEquipment: Array.from(eqMap.values()).sort((a, b) => b.count - a.count),
      byTechnician: Array.from(techMap.values()).sort((a, b) => b.total - a.total),
      preventiveAlerts,
    });
  }

  if (method === 'GET' && path === '/reports/costs') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }

    const daysParam = url.searchParams.get('days');
    let days: number | null = 30;
    if (daysParam === 'all' || daysParam === '0') {
      days = null;
    } else if (daysParam !== null) {
      const parsedDays = Number(daysParam);
      days = Number.isFinite(parsedDays) && parsedDays > 0 ? Math.min(parsedDays, 3650) : 30;
    }

    const startDate = url.searchParams.get('startDate')?.trim() || null;
    const endDate = url.searchParams.get('endDate')?.trim() || null;
    const sectorParam = url.searchParams.get('sectorId');
    const sectorId = sectorParam && Number.isInteger(Number(sectorParam)) ? Number(sectorParam) : null;
    const urgencyParam = url.searchParams.get('urgency');
    const urgency =
      urgencyParam && ['NONE', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(urgencyParam)
        ? urgencyParam
        : null;

    let startMs: number | null = null;
    let endMs: number | null = null;
    if (startDate || endDate) {
      if (startDate) {
        const parsed = Date.parse(`${startDate}T00:00:00.000Z`);
        if (Number.isFinite(parsed)) startMs = parsed;
      }
      if (endDate) {
        const parsed = Date.parse(`${endDate}T23:59:59.999Z`);
        if (Number.isFinite(parsed)) endMs = parsed;
      }
    } else if (days && days > 0) {
      startMs = Date.now() - days * 24 * 60 * 60 * 1000;
    }

    const orgTickets = db.tickets.filter(
      (t) => t.organizationId === user.organizationId && t.status !== 'CANCELED'
    );
    const dimensionFiltered = orgTickets.filter((t) => {
      if (sectorId && t.sectorId !== sectorId) return false;
      if (urgency && t.urgency !== urgency) return false;
      return true;
    });
    const periodFiltered = dimensionFiltered.filter((t) => {
      const ms = getTicketCostDate(t).getTime();
      if (startMs !== null && ms < startMs) return false;
      if (endMs !== null && ms > endMs) return false;
      return true;
    });

    const pricedTickets = periodFiltered.filter((t) => isPricedCost(t.maintenanceCost));
    const uninformedTicketsCount = periodFiltered.filter(
      (t) => t.status === 'CLOSED' && !isPricedCost(t.maintenanceCost)
    ).length;

    const totalCost = roundCurrency(
      pricedTickets.reduce((sum, t) => sum + (t.maintenanceCost as number), 0)
    );
    const pricedTicketsCount = pricedTickets.length;
    const averageCost =
      pricedTicketsCount > 0 ? roundCurrency(totalCost / pricedTicketsCount) : null;

    const sectorAgg = new Map<number, { sectorId: number; name: string; totalCost: number; count: number }>();
    const urgencyAgg = new Map<string, { totalCost: number; count: number }>();
    const periodTopEqAgg = new Map<string, { assetCode: string; model: string; totalCost: number; count: number }>();

    for (const t of pricedTickets) {
      const cost = t.maintenanceCost as number;
      const secName = db.sectors.find((s) => s.id === t.sectorId)?.name ?? 'Geral';
      const secCur = sectorAgg.get(t.sectorId) ?? {
        sectorId: t.sectorId,
        name: secName,
        totalCost: 0,
        count: 0,
      };
      secCur.totalCost = roundCurrency(secCur.totalCost + cost);
      secCur.count += 1;
      sectorAgg.set(t.sectorId, secCur);

      const urgCur = urgencyAgg.get(t.urgency) ?? { totalCost: 0, count: 0 };
      urgCur.totalCost = roundCurrency(urgCur.totalCost + cost);
      urgCur.count += 1;
      urgencyAgg.set(t.urgency, urgCur);

      if (t.equipmentId) {
        const eq = db.equipments.find((e) => e.id === t.equipmentId);
        if (eq) {
          const eqCur = periodTopEqAgg.get(eq.assetCode) ?? {
            assetCode: eq.assetCode,
            model: `${eq.type} · ${eq.model}`,
            totalCost: 0,
            count: 0,
          };
          eqCur.totalCost = roundCurrency(eqCur.totalCost + cost);
          eqCur.count += 1;
          periodTopEqAgg.set(eq.assetCode, eqCur);
        }
      }
    }

    const bySector = Array.from(sectorAgg.values())
      .map((s) => ({ ...s, avgCost: roundCurrency(s.totalCost / s.count) }))
      .sort((a, b) => b.totalCost - a.totalCost);

    const byUrgency = URGENCY_LABELS_LIST.map(({ level, label }) => {
      const agg = urgencyAgg.get(level);
      const count = agg?.count ?? 0;
      const sum = agg?.totalCost ?? 0;
      return {
        level,
        label,
        totalCost: sum,
        count,
        avgCost: count > 0 ? roundCurrency(sum / count) : null,
      };
    });

    const timeline = groupTicketsCostByPeriod(
      pricedTickets.map((t) => ({
        maintenanceCost: t.maintenanceCost as number,
        refDate: getTicketCostDate(t),
      }))
    );

    const topEquipment =
      Array.from(periodTopEqAgg.values()).sort((a, b) => b.totalCost - a.totalCost)[0] ?? null;

    const equipmentsCatalog = db.equipments
      .filter((eq) => eq.organizationId === user.organizationId && (!sectorId || eq.sectorId === sectorId))
      .map((eq) => {
        const secName = db.sectors.find((s) => s.id === eq.sectorId)?.name ?? 'Geral';
        const eqTickets = dimensionFiltered.filter((t) => t.equipmentId === eq.id);
        const breakdown = buildDemoEquipmentCostBreakdown(eqTickets);
        return {
          id: eq.id,
          assetCode: eq.assetCode,
          type: eq.type,
          model: eq.model,
          status: eq.status,
          sectorId: eq.sectorId,
          sectorName: secName,
          totalCost: breakdown.totalCost,
          pricedCount: breakdown.pricedCount,
          uninformedCount: breakdown.uninformedCount,
          avgCost: breakdown.averageCost,
          monthly: breakdown.monthly,
          annual: breakdown.annual,
        };
      })
      .sort((a, b) => b.totalCost - a.totalCost || a.assetCode.localeCompare(b.assetCode));

    const records = pricedTickets
      .map((t) => {
        const secName = db.sectors.find((s) => s.id === t.sectorId)?.name ?? 'Geral';
        const eq = t.equipmentId ? db.equipments.find((e) => e.id === t.equipmentId) : null;
        const tech = t.technicianId ? db.users.find((u) => u.id === t.technicianId) : null;
        return {
          id: t.id,
          protocol: t.protocol,
          title: t.title,
          urgency: t.urgency,
          status: t.status,
          maintenanceCost: t.maintenanceCost as number,
          date: getTicketCostDate(t).toISOString(),
          sectorId: t.sectorId,
          sectorName: secName,
          equipmentId: t.equipmentId,
          equipmentAssetCode: eq?.assetCode ?? null,
          equipmentModel: eq?.model ?? null,
          technicianName: tech?.name ?? null,
        };
      })
      .sort((a, b) => b.date.localeCompare(a.date));

    return jsonResponse({
      filters: { days, startDate, endDate, sectorId, urgency },
      totalCost,
      averageCost,
      pricedTicketsCount,
      uninformedTicketsCount,
      topEquipment,
      bySector,
      byUrgency,
      timelineMonthly: timeline.monthly,
      timelineAnnual: timeline.annual,
      equipmentsCatalog,
      records,
    });
  }

  const alertPatchMatch = /^\/alerts\/(\d+)$/.exec(path);
  if (method === 'PATCH' && alertPatchMatch) {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const id = Number(alertPatchMatch[1]);
    const alert = db.alerts.find((a) => a.id === id && a.organizationId === user.organizationId);
    if (!alert) return jsonResponse({ error: 'Alerta não encontrado.' }, 404);
    alert.status = String(body.status) as DemoAlert['status'];
    saveDb(db);
    return jsonResponse(alert);
  }

  if (method === 'GET' && path === '/reports/export.csv') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const days = Math.min(Math.max(Number(url.searchParams.get('days')) || 30, 1), 365);
    const sinceMs = Date.now() - days * 24 * 60 * 60 * 1000;
    const tickets = db.tickets.filter(
      (t) => t.organizationId === user.organizationId && new Date(t.createdAt).getTime() >= sinceMs
    );
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'REPORT_EXPORTED',
      targetType: 'Report',
      targetId: null,
      details: `Exportação CSV (${days}d, ${tickets.length} chamados).`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);

    const header =
      'Protocolo,Data Abertura,Titulo,Setor,Turno,Equipamento,Categoria,Urgencia,Status,SLA Status,Solicitante,Tecnico,Custo Manutencao (R$)';
    const rows = tickets.map((t) => {
      const sec = db.sectors.find((s) => s.id === t.sectorId)?.name ?? '';
      const eq = db.equipments.find((e) => e.id === t.equipmentId)?.assetCode ?? '';
      const req = db.users.find((u) => u.id === t.requesterId)?.name ?? '';
      const tech = t.technicianId ? db.users.find((u) => u.id === t.technicianId)?.name ?? '' : '';
      const costStr = isPricedCost(t.maintenanceCost) ? t.maintenanceCost.toFixed(2) : '';
      return [
        t.protocol,
        t.createdAt,
        t.title,
        sec,
        t.shift,
        eq,
        t.category,
        t.urgency,
        t.status,
        computeSlaState(t).status,
        req,
        tech,
        costStr,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(',');
    });
    return new Response('\uFEFF' + [header, ...rows].join('\n'), {
      status: 200,
      headers: { 'Content-Type': 'text/csv; charset=utf-8' },
    });
  }

  // Knowledge Base
  if (method === 'GET' && path === '/knowledge') {
    const list = db.articles.filter((a) => a.organizationId === user.organizationId && a.published);
    return jsonResponse(list);
  }

  if (method === 'POST' && path === '/knowledge') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const art: DemoArticle = {
      id: db.nextId++,
      organizationId: user.organizationId,
      title: String(body.title ?? '').trim(),
      category: String(body.category ?? 'Software').trim(),
      summary: String(body.summary ?? '').trim(),
      steps: String(body.steps ?? '').trim(),
      published: true,
      updatedAt: new Date().toISOString(),
    };
    db.articles.unshift(art);
    saveDb(db);
    return jsonResponse(art, 201);
  }

  const kbDelMatch = /^\/knowledge\/(\d+)$/.exec(path);
  if (method === 'DELETE' && kbDelMatch) {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const id = Number(kbDelMatch[1]);
    db.articles = db.articles.filter((a) => !(a.id === id && a.organizationId === user.organizationId));
    saveDb(db);
    return jsonResponse({ deleted: true });
  }

  // Admin Users, Org & Audit
  if (method === 'GET' && path === '/users') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const list = db.users
      .filter((u) => u.organizationId === user.organizationId)
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        shift: u.shift,
        active: u.active,
        sectorId: u.sectorId,
        sector: db.sectors.find((s) => s.id === u.sectorId) ?? null,
        _count: {
          requestedTickets: db.tickets.filter((t) => t.requesterId === u.id).length,
          assignedTickets: db.tickets.filter((t) => t.technicianId === u.id).length,
        },
      }));
    return jsonResponse(list);
  }

  if (method === 'POST' && path === '/users') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const nextRole = String(body.role ?? 'USER') as DemoUser['role'];
    if (user.role === 'SUPERVISOR' && nextRole === 'ADMIN') {
      return jsonResponse({ error: 'Supervisores não podem criar contas de Gestor/Admin.' }, 403);
    }
    const email = String(body.email ?? '').toLowerCase().trim();
    if (db.users.some((u) => u.email === email)) {
      return jsonResponse({ error: 'Já existe um usuário com este e-mail.' }, 409);
    }
    const created: DemoUser = {
      id: db.nextId++,
      name: String(body.name ?? '').trim(),
      email,
      password: String(body.password ?? '123456'),
      role: nextRole,
      shift: String(body.shift ?? '1º Turno'),
      active: true,
      organizationId: user.organizationId,
      sectorId: body.sectorId ? Number(body.sectorId) : null,
    };
    db.users.push(created);
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'USER_CREATED',
      targetType: 'User',
      targetId: String(created.id),
      details: `Usuário "${created.email}" (${created.role}) cadastrado.`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse(created, 201);
  }

  const userPatchMatch = /^\/users\/(\d+)$/.exec(path);
  if (method === 'PATCH' && userPatchMatch) {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const id = Number(userPatchMatch[1]);
    const target = db.users.find((u) => u.id === id && u.organizationId === user.organizationId);
    if (!target) return jsonResponse({ error: 'Usuário não encontrado.' }, 404);
    if (user.role === 'SUPERVISOR' && (target.role === 'ADMIN' || body.role === 'ADMIN')) {
      return jsonResponse({ error: 'Supervisores não podem modificar ou promover contas de Gestor/Admin.' }, 403);
    }
    if (id === user.id && (body.active === false || (body.role && body.role !== user.role))) {
      return jsonResponse({ error: 'Você não pode desativar ou alterar o perfil da própria conta.' }, 400);
    }
    if (typeof body.role === 'string') target.role = body.role as DemoUser['role'];
    if (typeof body.active === 'boolean') target.active = body.active;
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'USER_UPDATED',
      targetType: 'User',
      targetId: String(target.id),
      details: `Alterado "${target.email}" (role=${target.role}, active=${target.active}).`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse(target);
  }

  const userAnonMatch = /^\/users\/(\d+)\/anonymize$/.exec(path);
  if (method === 'POST' && userAnonMatch) {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const id = Number(userAnonMatch[1]);
    if (id === user.id) return jsonResponse({ error: 'Você não pode anonimizar a própria conta.' }, 400);
    const target = db.users.find((u) => u.id === id && u.organizationId === user.organizationId);
    if (!target) return jsonResponse({ error: 'Usuário não encontrado.' }, 404);
    if (user.role === 'SUPERVISOR' && target.role === 'ADMIN') {
      return jsonResponse({ error: 'Supervisores não podem anonimizar contas de Gestor/Admin.' }, 403);
    }
    target.name = `Usuário Anonimizado #${id}`;
    target.email = `anon-${id}-${Date.now()}@anonymized.local`;
    target.password = Math.random().toString(36);
    target.active = false;
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'USER_ANONYMIZED',
      targetType: 'User',
      targetId: String(id),
      details: `Conta #${id} anonimizada conforme LGPD.`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse(target);
  }

  if (method === 'GET' && path === '/organization') {
    const org = db.organizations.find((o) => o.id === user.organizationId);
    return org ? jsonResponse(org) : jsonResponse({ error: 'Não encontrada.' }, 404);
  }

  if (method === 'PATCH' && path === '/organization') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    const org = db.organizations.find((o) => o.id === user.organizationId);
    if (!org) return jsonResponse({ error: 'Não encontrada.' }, 404);
    if (typeof body.name === 'string' && body.name.trim()) org.name = body.name.trim();
    if (typeof body.defaultTheme === 'string') org.defaultTheme = body.defaultTheme;
    if (body.preventiveThreshold !== undefined) org.preventiveThreshold = Number(body.preventiveThreshold);
    if (typeof body.onboardingDone === 'boolean') org.onboardingDone = body.onboardingDone;
    db.auditLogs.unshift({
      id: db.nextId++,
      organizationId: user.organizationId,
      actorId: user.id,
      actorEmail: user.email,
      action: 'ORG_UPDATED',
      targetType: 'Organization',
      targetId: String(org.id),
      details: `Configuração atualizada (tema=${org.defaultTheme}, limitePreventiva=${org.preventiveThreshold}, onboarding=${org.onboardingDone}).`,
      createdAt: new Date().toISOString(),
    });
    saveDb(db);
    return jsonResponse(org);
  }

  if (method === 'GET' && path === '/audit-logs') {
    if (!['SUPERVISOR', 'ADMIN'].includes(user.role)) {
      return jsonResponse({ error: 'Permissão insuficiente.' }, 403);
    }
    return jsonResponse(db.auditLogs.filter((l) => l.organizationId === user.organizationId).slice(0, 50));
  }

  return jsonResponse({ error: `Rota demo não encontrada: ${method} ${path}` }, 404);
}

let installed = false;

export function installDemoApi() {
  if (installed) return;
  installed = true;

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const pathWithQuery =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.pathname + input.search
          : input.url;

    if (!pathWithQuery.startsWith('/api/')) {
      return originalFetch(input, init);
    }

    return handleDemoRequest(pathWithQuery, init);
  };
}
