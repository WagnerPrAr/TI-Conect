import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const sectorNames = ['Produção', 'Logística', 'Administrativo', 'Laboratório', 'TI'];
  const sectors: Record<string, number> = {};

  for (const name of sectorNames) {
    const sector = await prisma.sector.upsert({
      where: { name },
      update: {},
      create: { name },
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
    },
    {
      name: 'Rafael Duarte',
      email: 'tecnico@ticonect.local',
      role: 'TECH',
      shift: 'Comercial',
      sectorId: sectors['TI'],
    },
    {
      name: 'Ana Paula',
      email: 'supervisor@ticonect.local',
      role: 'SUPERVISOR',
      shift: '1º Turno',
      sectorId: sectors['Logística'],
    },
    {
      name: 'Wagner Araújo',
      email: 'gestor@ticonect.local',
      role: 'ADMIN',
      shift: 'Comercial',
      sectorId: sectors['TI'],
    },
  ];

  const users: Record<string, number> = {};
  for (const u of usersData) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash },
    });
    users[u.role] = user.id;
  }

  const equipmentsData = [
    { assetCode: 'SRV-001', type: 'Servidor', model: 'Dell PowerEdge T150', sectorId: sectors['TI'] },
    { assetCode: 'IMP-002', type: 'Impressora', model: 'Zebra ZT230 Etiquetas', sectorId: sectors['Logística'] },
    { assetCode: 'CPU-014', type: 'Desktop', model: 'Lenovo ThinkCentre M70q', sectorId: sectors['Produção'] },
    { assetCode: 'MON-008', type: 'Monitor', model: 'Dell P2422H 24"', sectorId: sectors['Laboratório'] },
    { assetCode: 'ROT-004', type: 'Roteador', model: 'Ubiquiti UniFi U6', sectorId: sectors['Administrativo'] },
  ];

  const equipments: Record<string, number> = {};
  for (const eq of equipmentsData) {
    const record = await prisma.equipment.upsert({
      where: { assetCode: eq.assetCode },
      update: {},
      create: eq,
    });
    equipments[eq.assetCode] = record.id;
  }

  const ticketsData = [
    {
      protocol: 'TC-0482',
      title: 'Queda de rede no Galpão B',
      description: 'Sem conexão com o sistema interno em todas as bancadas do Galpão B.',
      category: 'Rede',
      shift: '1º Turno',
      urgency: 'CRITICAL',
      status: 'IN_PROGRESS',
      requesterId: users['USER'],
      technicianId: users['TECH'],
      equipmentId: equipments['SRV-001'],
      sectorId: sectors['Produção'],
    },
    {
      protocol: 'TC-0481',
      title: 'Impressora de etiquetas travando papel',
      description: 'A cada 5 etiquetas impressas o rolete trava e acende luz vermelha.',
      category: 'Hardware',
      shift: '1º Turno',
      urgency: 'HIGH',
      status: 'WAITING_RESOURCE',
      requesterId: users['SUPERVISOR'],
      technicianId: users['TECH'],
      equipmentId: equipments['IMP-002'],
      sectorId: sectors['Logística'],
    },
    {
      protocol: 'TC-0479',
      title: 'Lentidão ao abrir apontamento de produção',
      description: 'Tela leva mais de 2 minutos para carregar após o login.',
      category: 'Software',
      shift: '1º Turno',
      urgency: 'MEDIUM',
      status: 'OPEN',
      requesterId: users['USER'],
      equipmentId: equipments['CPU-014'],
      sectorId: sectors['Produção'],
    },
    {
      protocol: 'TC-0468',
      title: 'Mouse sem resposta na estação 04',
      description: 'Troca de pilha não resolveu, cursor não se move.',
      category: 'Periférico',
      shift: '1º Turno',
      urgency: 'LOW',
      status: 'CLOSED',
      requesterId: users['USER'],
      technicianId: users['TECH'],
      equipmentId: equipments['CPU-014'],
      sectorId: sectors['Produção'],
      closedAt: new Date(),
    },
  ];

  for (const t of ticketsData) {
    await prisma.ticket.upsert({
      where: { protocol: t.protocol },
      update: {},
      create: t,
    });
  }

  console.log('Seed concluído! Usuários demo (senha: 123456):');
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
