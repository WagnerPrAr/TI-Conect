import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const org = await prisma.organization.upsert({
    where: { slug: 'senai-demo' },
    update: {},
    create: {
      name: 'SENAI Tech Demo',
      slug: 'senai-demo',
      plan: 'PRO',
      defaultTheme: 'indigo',
      preventiveThreshold: 5,
      onboardingDone: true,
    },
  });

  const sectorNames = ['Produção', 'Logística', 'Administrativo', 'Laboratório', 'TI'];
  const sectors: Record<string, number> = {};

  for (const name of sectorNames) {
    const sector = await prisma.sector.upsert({
      where: { organizationId_name: { organizationId: org.id, name } },
      update: {},
      create: { name, organizationId: org.id },
    });
    sectors[name] = sector.id;
  }

  const passwordHash = await bcrypt.hash('123456', 10);

  const usersData = [
    {
      name: 'Carlos Mendes',
      email: 'carlos@ticonect.local',
      role: 'USER',
      shift: '1º Turno',
      sectorId: sectors['Produção'],
      organizationId: org.id,
    },
    {
      name: 'Rafael Duarte',
      email: 'tecnico@ticonect.local',
      role: 'TECH',
      shift: 'Comercial',
      sectorId: sectors['TI'],
      organizationId: org.id,
    },
    {
      name: 'Ana Paula',
      email: 'supervisor@ticonect.local',
      role: 'SUPERVISOR',
      shift: '1º Turno',
      sectorId: sectors['Logística'],
      organizationId: org.id,
    },
    {
      name: 'Wagner Araújo',
      email: 'gestor@ticonect.local',
      role: 'ADMIN',
      shift: 'Comercial',
      sectorId: sectors['TI'],
      organizationId: org.id,
    },
  ];

  const users: Record<string, number> = {};
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { organizationId: org.id },
      create: { ...u, passwordHash },
    });
    users[u.role] = user.id;
  }

  const equipmentsData = [
    {
      assetCode: 'SRV-001',
      type: 'Servidor',
      model: 'Dell PowerEdge T150',
      sectorId: sectors['TI'],
      organizationId: org.id,
    },
    {
      assetCode: 'IMP-002',
      type: 'Impressora',
      model: 'Zebra ZT230 Etiquetas',
      sectorId: sectors['Logística'],
      organizationId: org.id,
    },
    {
      assetCode: 'CPU-014',
      type: 'Desktop',
      model: 'Lenovo ThinkCentre M70q',
      sectorId: sectors['Produção'],
      organizationId: org.id,
    },
    {
      assetCode: 'MON-008',
      type: 'Monitor',
      model: 'Dell P2422H 24"',
      sectorId: sectors['Laboratório'],
      organizationId: org.id,
    },
    {
      assetCode: 'ROT-004',
      type: 'Roteador',
      model: 'Ubiquiti UniFi U6',
      sectorId: sectors['Administrativo'],
      organizationId: org.id,
    },
  ];

  const equipments: Record<string, number> = {};
  for (const eq of equipmentsData) {
    const record = await prisma.equipment.upsert({
      where: { organizationId_assetCode: { organizationId: org.id, assetCode: eq.assetCode } },
      update: {},
      create: eq,
    });
    equipments[eq.assetCode] = record.id;
  }

  const slaDueHours: Record<string, number> = {
    CRITICAL: 2,
    HIGH: 8,
    MEDIUM: 24,
    LOW: 48,
    NONE: 72,
  };
  const hoursFromNow = (h: number) => new Date(Date.now() + h * 60 * 60 * 1000);
  const daysAgo = (d: number) => new Date(Date.now() - d * 24 * 60 * 60 * 1000);

  const ticketsData = [
    {
      protocol: 'TC-0482',
      title: 'Queda de rede no Galpão B',
      description: 'Sem conexão com o sistema interno em todas as bancadas do Galpão B.',
      category: 'Rede / Internet',
      shift: '1º Turno',
      urgency: 'CRITICAL',
      status: 'IN_PROGRESS',
      organizationId: org.id,
      requesterId: users['USER'],
      technicianId: users['TECH'],
      equipmentId: equipments['SRV-001'],
      sectorId: sectors['Produção'],
      firstResponseAt: new Date(),
      slaDueAt: hoursFromNow(slaDueHours.CRITICAL),
      maintenanceCost: null,
    },
    {
      protocol: 'TC-0481',
      title: 'Impressora de etiquetas travando papel',
      description: 'A cada 5 etiquetas impressas o rolete trava e acende luz vermelha.',
      category: 'Hardware',
      shift: '1º Turno',
      urgency: 'HIGH',
      status: 'WAITING_RESOURCE',
      organizationId: org.id,
      requesterId: users['SUPERVISOR'],
      technicianId: users['TECH'],
      equipmentId: equipments['IMP-002'],
      sectorId: sectors['Logística'],
      firstResponseAt: new Date(),
      slaDueAt: hoursFromNow(slaDueHours.HIGH),
      maintenanceCost: null,
    },
    {
      protocol: 'TC-0479',
      title: 'Lentidão ao abrir apontamento de produção',
      description: 'Tela leva mais de 2 minutos para carregar após o login.',
      category: 'Software',
      shift: '1º Turno',
      urgency: 'MEDIUM',
      status: 'OPEN',
      organizationId: org.id,
      requesterId: users['USER'],
      equipmentId: equipments['CPU-014'],
      sectorId: sectors['Produção'],
      slaDueAt: hoursFromNow(slaDueHours.MEDIUM),
      maintenanceCost: null,
    },
    {
      protocol: 'TC-0468',
      title: 'Mouse sem resposta na estação 04',
      description: 'Troca de pilha não resolveu, cursor não se move.',
      category: 'Periférico',
      shift: '1º Turno',
      urgency: 'LOW',
      status: 'CLOSED',
      organizationId: org.id,
      requesterId: users['USER'],
      technicianId: users['TECH'],
      equipmentId: equipments['CPU-014'],
      sectorId: sectors['Produção'],
      firstResponseAt: new Date(),
      closedAt: new Date(),
      slaDueAt: hoursFromNow(slaDueHours.LOW),
      maintenanceCost: 85.0,
    },
    {
      protocol: 'TC-0455',
      title: 'Troca de cabeça térmica da impressora Zebra',
      description: 'Falha recorrente na impressão de códigos de barras de expedição.',
      category: 'Impressora',
      shift: '1º Turno',
      urgency: 'HIGH',
      status: 'CLOSED',
      organizationId: org.id,
      requesterId: users['SUPERVISOR'],
      technicianId: users['TECH'],
      equipmentId: equipments['IMP-002'],
      sectorId: sectors['Logística'],
      createdAt: daysAgo(25),
      firstResponseAt: daysAgo(25),
      closedAt: daysAgo(24),
      slaDueAt: hoursFromNow(slaDueHours.HIGH),
      maintenanceCost: 420.5,
    },
    {
      protocol: 'TC-0442',
      title: 'Substituição de fonte redundante do servidor',
      description: 'Alarme sonoro na fonte secundária do rack principal.',
      category: 'Hardware',
      shift: 'Comercial',
      urgency: 'CRITICAL',
      status: 'CLOSED',
      organizationId: org.id,
      requesterId: users['ADMIN'],
      technicianId: users['TECH'],
      equipmentId: equipments['SRV-001'],
      sectorId: sectors['TI'],
      createdAt: daysAgo(58),
      firstResponseAt: daysAgo(58),
      closedAt: daysAgo(57),
      slaDueAt: hoursFromNow(slaDueHours.CRITICAL),
      maintenanceCost: 680.0,
    },
    {
      protocol: 'TC-0430',
      title: 'Substituição de injetor PoE do ponto de acesso',
      description: 'Oscilação de sinal Wi-Fi no setor Administrativo.',
      category: 'Rede / Internet',
      shift: 'Comercial',
      urgency: 'MEDIUM',
      status: 'CLOSED',
      organizationId: org.id,
      requesterId: users['ADMIN'],
      technicianId: users['TECH'],
      equipmentId: equipments['ROT-004'],
      sectorId: sectors['Administrativo'],
      createdAt: daysAgo(95),
      firstResponseAt: daysAgo(95),
      closedAt: daysAgo(94),
      slaDueAt: hoursFromNow(slaDueHours.MEDIUM),
      maintenanceCost: 310.0,
    },
    {
      protocol: 'TC-0418',
      title: 'Ajuste de brilho e cabo DisplayPort',
      description: 'Conector frouxo causando intermitência no monitor do laboratório.',
      category: 'Hardware',
      shift: '1º Turno',
      urgency: 'LOW',
      status: 'CLOSED',
      organizationId: org.id,
      requesterId: users['USER'],
      technicianId: users['TECH'],
      equipmentId: equipments['MON-008'],
      sectorId: sectors['Laboratório'],
      createdAt: daysAgo(150),
      firstResponseAt: daysAgo(150),
      closedAt: daysAgo(149),
      slaDueAt: hoursFromNow(slaDueHours.LOW),
      maintenanceCost: null,
    },
    {
      protocol: 'TC-0395',
      title: 'Manutenção preventiva e troca de SSD RAID',
      description: 'Substituição programada de disco degradado no servidor.',
      category: 'Hardware',
      shift: 'Comercial',
      urgency: 'HIGH',
      status: 'CLOSED',
      organizationId: org.id,
      requesterId: users['ADMIN'],
      technicianId: users['TECH'],
      equipmentId: equipments['SRV-001'],
      sectorId: sectors['TI'],
      createdAt: daysAgo(390),
      firstResponseAt: daysAgo(390),
      closedAt: daysAgo(389),
      slaDueAt: hoursFromNow(slaDueHours.HIGH),
      maintenanceCost: 540.0,
    },
  ];

  for (const t of ticketsData) {
    await prisma.ticket.upsert({
      where: { organizationId_protocol: { organizationId: org.id, protocol: t.protocol } },
      update: { slaDueAt: t.slaDueAt, maintenanceCost: t.maintenanceCost },
      create: t,
    });
  }

  const articlesData = [
    {
      title: 'Impressora de etiquetas travando ou sem puxar papel',
      category: 'Impressora',
      summary: 'Verificações rápidas para destravar rolo de etiquetas e recalibrar o sensor.',
      steps:
        '1. Desligue a impressora na chave lateral e aguarde 10 segundos.\n2. Abra a tampa superior e verifique se há pedaço de etiqueta preso no rolete.\n3. Feche a tampa até ouvir o clique e pressione o botão FEED por 3 segundos para recalibrar.',
    },
    {
      title: 'Sistema ERP ou tela de apontamento muito lenta',
      category: 'Software',
      summary: 'Como limpar cache do navegador e liberar memória sem perder seu login.',
      steps:
        '1. Feche abas não utilizadas no navegador.\n2. Pressione Ctrl+Shift+R para recarregar o sistema ignorando cache antigo.\n3. Se continuar lento para todo o setor, abra um chamado informando o horário.',
    },
    {
      title: 'Sem acesso à internet ou rede interna no setor',
      category: 'Rede / Internet',
      summary: 'Checagem rápida de cabo de rede e impacto coletivo antes de acionar a TI.',
      steps:
        '1. Confira se o cabo azul/cinza de rede atrás do computador está encaixado com a luz acesa.\n2. Pergunte a um colega próximo se o sistema também caiu para ele.\n3. Se afetar mais de uma pessoa, abra chamado com urgência Crítica.',
    },
    {
      title: 'Segundo monitor sem imagem ou resolução incorreta',
      category: 'Hardware',
      summary: 'Atalho rápido do Windows para reativar a segunda tela.',
      steps:
        '1. Confira se o cabo de força e o cabo HDMI/DisplayPort do monitor estão firmes.\n2. Pressione as teclas Windows + P e escolha "Estender".\n3. Caso a tela pisque e apague novamente, registre o chamado com o ID do monitor.',
    },
  ];

  for (const art of articlesData) {
    const exists = await prisma.knowledgeArticle.findFirst({
      where: { organizationId: org.id, title: art.title },
    });
    if (!exists) {
      await prisma.knowledgeArticle.create({
        data: { ...art, authorId: users['TECH'], organizationId: org.id },
      });
    }
  }

  console.log(`Seed concluído para "${org.name}"! Usuários demo (senha: 123456):`);
  console.log('- Colaborador: carlos@ticonect.local');
  console.log('- Técnico TI:  tecnico@ticonect.local');
  console.log('- Supervisor:  supervisor@ticonect.local');
  console.log('- Gestor/Adm:  gestor@ticonect.local');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
