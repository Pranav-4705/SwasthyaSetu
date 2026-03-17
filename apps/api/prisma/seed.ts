import { PrismaClient, Role, Sex, FacilityType, InventoryItemType, AlertSeverity, AlertStatus, DiseaseCategory, BedStatus } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

function daysAgo(n: number) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

function yearsAgo(n: number) {
  const d = new Date();
  d.setFullYear(d.getFullYear() - n);
  return d;
}

async function main() {
  // Clear in dependency order
  await prisma.auditLog.deleteMany();
  await prisma.intervention.deleteMany();
  await prisma.alertAssignment.deleteMany();
  await prisma.alert.deleteMany();
  await prisma.telemedicineRequest.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.facilityInventoryItem.deleteMany();
  await prisma.bed.deleteMany();
  await prisma.healthFacility.deleteMany();
  await prisma.householdVisit.deleteMany();
  await prisma.beneficiary.deleteMany();
  await prisma.governmentScheme.deleteMany();
  await prisma.immunization.deleteMany();
  await prisma.nutritionRecord.deleteMany();
  await prisma.diseaseCase.deleteMany();
  await prisma.elderlyRecord.deleteMany();
  await prisma.adolescentRecord.deleteMany();
  await prisma.childRecord.deleteMany();
  await prisma.pregnancy.deleteMany();
  await prisma.citizen.deleteMany();
  await prisma.householdAssignment.deleteMany();
  await prisma.household.deleteMany();
  await prisma.slumCluster.deleteMany();
  await prisma.ward.deleteMany();
  await prisma.zone.deleteMany();
  await prisma.user.deleteMany();

  // Zones & wards
  const zones = await prisma.zone.createManyAndReturn({
    data: [
      { code: 'Z-NORTH', name: 'North Zone' },
      { code: 'Z-CENTRAL', name: 'Central Zone' },
      { code: 'Z-SOUTH', name: 'South Zone' },
    ],
  });

  const wardSeed = [
    { code: 'W-01', name: 'Siddheshwar Ward', zoneCode: 'Z-CENTRAL' },
    { code: 'W-02', name: 'Railway Station Ward', zoneCode: 'Z-CENTRAL' },
    { code: 'W-03', name: 'Hotgi Road Ward', zoneCode: 'Z-SOUTH' },
    { code: 'W-04', name: 'Akkalkot Road Ward', zoneCode: 'Z-NORTH' },
    { code: 'W-05', name: 'Vijapur Road Ward', zoneCode: 'Z-NORTH' },
    { code: 'W-06', name: 'Kumbhari Naka Ward', zoneCode: 'Z-SOUTH' },
  ];

  const wards = await Promise.all(
    wardSeed.map((w) =>
      prisma.ward.create({
        data: {
          code: w.code,
          name: w.name,
          zoneId: zones.find((z) => z.code === w.zoneCode)!.id,
        },
      }),
    ),
  );

  // Slum clusters (dense pockets)
  const clusters = await prisma.slumCluster.createManyAndReturn({
    data: [
      { name: 'Bale Slum Pocket', wardId: wards[2].id, isHighDensity: true },
      { name: 'Dongaon Chawl Cluster', wardId: wards[1].id, isHighDensity: true },
      { name: 'Kumbhari Labour Line', wardId: wards[5].id, isHighDensity: true },
      { name: 'Market Yard Fringe', wardId: wards[0].id, isHighDensity: false },
      { name: 'Industrial Belt Hamlet', wardId: wards[2].id, isHighDensity: false },
    ],
  });

  // Users
  const passwordHash = await bcrypt.hash('Password@123', 10);
  const superAdmin = await prisma.user.create({
    data: { email: 'superadmin@smc.local', name: 'Super Admin', role: Role.SUPER_ADMIN, passwordHash },
  });

  const admin = await prisma.user.create({
    data: { email: 'admin@smc.local', name: 'SMC Admin', role: Role.ADMIN, passwordHash },
  });

  const mo = await prisma.user.create({
    data: {
      email: 'mo.central@smc.local',
      name: 'Medical Officer (Central)',
      role: Role.MEDICAL_OFFICER,
      passwordHash,
      zoneId: zones.find((z) => z.code === 'Z-CENTRAL')!.id,
    },
  });

  const asha1 = await prisma.user.create({
    data: {
      email: 'asha.w02@smc.local',
      name: 'ASHA Worker (W-02)',
      role: Role.ASHA_WORKER,
      passwordHash,
      wardId: wards.find((w) => w.code === 'W-02')!.id,
      zoneId: zones.find((z) => z.code === 'Z-CENTRAL')!.id,
    },
  });

  const asha2 = await prisma.user.create({
    data: {
      email: 'asha.w03@smc.local',
      name: 'ASHA Worker (W-03)',
      role: Role.ASHA_WORKER,
      passwordHash,
      wardId: wards.find((w) => w.code === 'W-03')!.id,
      zoneId: zones.find((z) => z.code === 'Z-SOUTH')!.id,
    },
  });

  const hospitalStaff = await prisma.user.create({
    data: {
      email: 'staff.smc.hosp@smc.local',
      name: 'Hospital Staff',
      role: Role.HOSPITAL_STAFF,
      passwordHash,
    },
  });

  // Facilities
  const facilities = await prisma.healthFacility.createManyAndReturn({
    data: [
      {
        name: 'SMC City Hospital',
        type: FacilityType.HOSPITAL,
        address: 'Civil Lines, Solapur',
        latitude: 17.6599,
        longitude: 75.9064,
        wardId: wards[0].id,
      },
      {
        name: 'UPHC Railway Station',
        type: FacilityType.UPHC,
        address: 'Near Railway Station, Solapur',
        latitude: 17.6752,
        longitude: 75.9076,
        wardId: wards[1].id,
      },
      {
        name: 'PHC Hotgi Road',
        type: FacilityType.PHC,
        address: 'Hotgi Rd, Solapur',
        latitude: 17.6385,
        longitude: 75.9201,
        wardId: wards[2].id,
      },
    ],
  });

  // Beds and inventory
  for (const f of facilities) {
    const bedCount = f.type === FacilityType.HOSPITAL ? 60 : 20;
    await prisma.bed.createMany({
      data: Array.from({ length: bedCount }).map((_, i) => ({
        facilityId: f.id,
        wardName: f.type === FacilityType.HOSPITAL ? (i < 10 ? 'ICU' : 'General') : 'OPD',
        status:
          f.name === 'PHC Hotgi Road'
            ? i % 10 === 0
              ? BedStatus.MAINTENANCE
              : i % 6 === 0
                ? BedStatus.AVAILABLE
                : BedStatus.OCCUPIED
            : i % 9 === 0
              ? BedStatus.MAINTENANCE
              : i % 3 === 0
                ? BedStatus.OCCUPIED
                : BedStatus.AVAILABLE,
      })),
    });

    await prisma.facilityInventoryItem.createMany({
      data: [
        {
          facilityId: f.id,
          type: InventoryItemType.MEDICINE,
          name: 'Paracetamol 500mg',
          unit: 'tablets',
          quantity: f.type === FacilityType.HOSPITAL ? 8000 : 2500,
          reorderLevel: 1500,
        },
        {
          facilityId: f.id,
          type: InventoryItemType.MEDICINE,
          name: 'ORS Sachet',
          unit: 'sachets',
          quantity: f.name === 'PHC Hotgi Road' ? 180 : f.type === FacilityType.HOSPITAL ? 1200 : 400,
          reorderLevel: 300,
        },
        {
          facilityId: f.id,
          type: InventoryItemType.VACCINE,
          name: 'BCG',
          unit: 'doses',
          quantity: f.type === FacilityType.HOSPITAL ? 180 : 80,
          reorderLevel: 60,
          expiryDate: daysAgo(-120),
        },
        {
          facilityId: f.id,
          type: InventoryItemType.VACCINE,
          name: 'Pentavalent',
          unit: 'doses',
          quantity: f.type === FacilityType.HOSPITAL ? 140 : 45,
          reorderLevel: 50,
          expiryDate: daysAgo(-90),
        },
        {
          facilityId: f.id,
          type: InventoryItemType.EQUIPMENT,
          name: 'BP Monitor',
          unit: 'units',
          quantity: f.type === FacilityType.HOSPITAL ? 15 : 6,
          reorderLevel: 2,
          statusNote: f.name === 'UPHC Railway Station' ? '1 unit broken; replacement requested' : '2 units due for calibration',
        },
      ],
    });
  }

  // Schemes
  const schemes = await prisma.governmentScheme.createManyAndReturn({
    data: [
      { code: 'JSY', name: 'Janani Suraksha Yojana', description: 'Safe delivery incentives & ANC support' },
      { code: 'PMJAY', name: 'PM-JAY', description: 'Ayushman Bharat health coverage' },
      { code: 'POSHAN', name: 'POSHAN Abhiyaan', description: 'Nutrition support and monitoring' },
    ],
  });

  // Households + citizens (assigned to ASHA)
  const households: { id: string; wardId: string }[] = [];
  for (let i = 0; i < 40; i++) {
    const ward = i % 2 === 0 ? wards[1] : wards[2];
    const cluster = i % 3 === 0 ? clusters[1] : i % 5 === 0 ? clusters[0] : null;
    const hh = await prisma.household.create({
      data: {
        householdCode: `SOL-HH-${String(i + 1).padStart(4, '0')}`,
        addressLine1: `${10 + (i % 30)} Lane ${i % 7 === 0 ? 'Chawl' : 'Nagar'}`,
        addressLine2: ward.name,
        pincode: '413001',
        zoneId: ward.zoneId,
        wardId: ward.id,
        slumClusterId: cluster?.id,
        latitude: 17.66 + (i % 9) * 0.0012,
        longitude: 75.90 + (i % 9) * 0.0011,
      },
      select: { id: true, wardId: true },
    });
    households.push(hh);
  }

  // Assign households
  for (const [idx, hh] of households.entries()) {
    const worker = idx % 2 === 0 ? asha1 : asha2;
    await prisma.householdAssignment.create({
      data: { householdId: hh.id, userId: worker.id, active: true },
    });
  }

  // Citizens with mixed profiles
  const citizenIds: string[] = [];
  for (const [idx, hh] of households.entries()) {
    const base = idx * 3;
    const members = 3 + (idx % 3); // 3-5 members
    for (let m = 0; m < members; m++) {
      const age = m === 0 ? 28 + (idx % 8) : m === 1 ? 2 + (idx % 4) : 55 + (idx % 20);
      const sex = m === 0 ? Sex.FEMALE : m === 1 ? (idx % 2 === 0 ? Sex.MALE : Sex.FEMALE) : Sex.MALE;
      const citizen = await prisma.citizen.create({
        data: {
          householdId: hh.id,
          fullName: `Citizen ${base + m + 1}`,
          sex,
          dateOfBirth: yearsAgo(age),
          phone: m === 0 ? `9${String(800000000 + idx).slice(0, 9)}` : undefined,
          aadhaarLast4: String(1000 + ((idx * 17 + m * 31) % 8999)),
        },
      });
      citizenIds.push(citizen.id);

      // Maternal
      if (m === 0 && age >= 18 && age <= 40 && idx % 3 === 0) {
        await prisma.pregnancy.create({
          data: {
            citizenId: citizen.id,
            lmpDate: daysAgo(70 + (idx % 20)),
            eddDate: daysAgo(-210 + (idx % 10)),
            ancVisits: 1 + (idx % 4),
            hb: 9.5 + (idx % 6) * 0.4,
            isHighRisk: idx % 9 === 0,
            riskNotes: idx % 9 === 0 ? 'Previous C-section, anemia risk' : undefined,
            bpSystolic: 110 + (idx % 4) * 5,
            bpDiastolic: 70 + (idx % 3) * 4,
          },
        });
        await prisma.beneficiary.create({
          data: { schemeId: schemes.find((s) => s.code === 'JSY')!.id, citizenId: citizen.id },
        });
      }

      // Child
      if (m === 1 && age <= 5) {
        await prisma.childRecord.create({
          data: {
            citizenId: citizen.id,
            birthWeightKg: 2.2 + (idx % 5) * 0.25,
            stuntingRisk: idx % 7 === 0,
            wastingRisk: idx % 11 === 0,
          },
        });
        await prisma.immunization.createMany({
          data: [
            { citizenId: citizen.id, vaccineName: 'BCG', givenAt: daysAgo(500 - idx * 2) },
            { citizenId: citizen.id, vaccineName: 'Pentavalent', doseNumber: 1, givenAt: daysAgo(420 - idx * 2) },
            { citizenId: citizen.id, vaccineName: 'Pentavalent', doseNumber: 2, givenAt: idx % 4 === 0 ? undefined : daysAgo(360 - idx * 2), dueDate: daysAgo(360 - idx * 2) },
          ],
        });
        await prisma.nutritionRecord.create({
          data: {
            citizenId: citizen.id,
            muacMm: 125 - (idx % 8) * 2,
            notes: idx % 8 === 0 ? 'Moderate undernutrition suspected' : undefined,
            recordedAt: daysAgo(10 + (idx % 15)),
          },
        });
        await prisma.beneficiary.create({
          data: { schemeId: schemes.find((s) => s.code === 'POSHAN')!.id, citizenId: citizen.id },
        });
      }

      // Elderly
      if (m >= 2 && age >= 55) {
        await prisma.elderlyRecord.create({
          data: {
            citizenId: citizen.id,
            fallRisk: idx % 6 === 0,
            ncdRisk: idx % 5 === 0,
            followUpNeeded: idx % 4 === 0,
          },
        });
        if (idx % 4 === 0 || idx % 5 === 0) {
          await prisma.beneficiary.create({
            data: { schemeId: schemes.find((s) => s.code === 'PMJAY')!.id, citizenId: citizen.id },
          });
        }
        // NCD disease cases (HTN/DM)
        if (idx % 5 === 0) {
          await prisma.diseaseCase.create({
            data: {
              citizenId: citizen.id,
              category: DiseaseCategory.NCD,
              diseaseName: idx % 10 === 0 ? 'Diabetes' : 'Hypertension',
              symptoms: 'Follow-up required, medication adherence check',
              wardId: hh.wardId,
              severity: idx % 10 === 0 ? AlertSeverity.MEDIUM : AlertSeverity.LOW,
              reportedAt: daysAgo(40 + (idx % 30)),
            },
          });
        }
      }
    }
  }

  // Communicable disease cases cluster for outbreak panel
  const outbreakWard = wards[2];
  const outbreakCitizens = citizenIds.slice(0, 12);
  for (let i = 0; i < outbreakCitizens.length; i++) {
    await prisma.diseaseCase.create({
      data: {
        citizenId: outbreakCitizens[i],
        category: DiseaseCategory.COMMUNICABLE,
        diseaseName: i % 2 === 0 ? 'Dengue-like illness' : 'Acute Gastroenteritis',
        symptoms: i % 2 === 0 ? 'Fever, body ache, headache' : 'Diarrhea, dehydration',
        wardId: outbreakWard.id,
        severity: i % 6 === 0 ? AlertSeverity.HIGH : AlertSeverity.MEDIUM,
        reportedAt: daysAgo(14 - i),
      },
    });
  }

  // Alerts + interventions
  const alert1 = await prisma.alert.create({
    data: {
      title: 'Possible dengue cluster (Hotgi Road)',
      description: 'Spike in febrile illness reports in last 7 days.',
      severity: AlertSeverity.HIGH,
      status: AlertStatus.OPEN,
      wardId: outbreakWard.id,
      zoneId: outbreakWard.zoneId,
      createdByUserId: mo.id,
    },
  });
  await prisma.alertAssignment.create({ data: { alertId: alert1.id, userId: asha2.id } });
  await prisma.intervention.create({
    data: {
      alertId: alert1.id,
      assignedToUserId: asha2.id,
      status: 'IN_PROGRESS',
      notes: 'Door-to-door fever survey; larvicide recommendation to ward office.',
    },
  });

  const alert2 = await prisma.alert.create({
    data: {
      title: 'Low Pentavalent stock at UPHC Railway Station',
      description: 'Stock below reorder level.',
      severity: AlertSeverity.MEDIUM,
      status: AlertStatus.IN_PROGRESS,
      wardId: wards[1].id,
      zoneId: wards[1].zoneId,
      createdByUserId: hospitalStaff.id,
    },
  });
  await prisma.intervention.create({
    data: {
      alertId: alert2.id,
      assignedToUserId: hospitalStaff.id,
      status: 'IN_PROGRESS',
      notes: 'Requisition raised; expected replenishment in 48 hours.',
    },
  });

  // Audit log sample
  await prisma.auditLog.create({
    data: {
      userId: superAdmin.id,
      action: 'SEED_COMPLETED',
      entity: 'SYSTEM',
      metadata: { wards: wards.length, households: households.length, facilities: facilities.length },
    },
  });

  console.log('Seed complete. Demo logins:');
  console.log(' - superadmin@smc.local / Password@123');
  console.log(' - admin@smc.local / Password@123');
  console.log(' - mo.central@smc.local / Password@123');
  console.log(' - asha.w02@smc.local / Password@123');
  console.log(' - asha.w03@smc.local / Password@123');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

