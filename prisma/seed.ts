import {
  PrismaClient,
  UserRole,
  VetVerificationStatus,
  AnimalSpecies,
  AnimalSex,
  RecordType,
  MedicationStatus,
  ScanStatus,
  ConsultationStatus,
  ScreeningPriority,
  PredictedClass,
  PredictionStatus,
  ModelFramework,
  ModelStatus
} from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting VetVision AI database seed (DEVELOPMENT ONLY)...');

  // 1. Password hashing with Argon2id
  const ownerPasswordHash = await argon2.hash('DevOwner123!');
  const vetPasswordHash = await argon2.hash('DevVet123!');
  const adminPasswordHash = await argon2.hash('DevAdmin123!');

  // 2. Upsert Admin User
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@vetvision.ai' },
    update: {
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      firstName: 'Sarah',
      lastName: 'Connor (Admin)'
    },
    create: {
      email: 'admin@vetvision.ai',
      passwordHash: adminPasswordHash,
      role: UserRole.ADMIN,
      firstName: 'Sarah',
      lastName: 'Connor (Admin)',
      phone: '+1-555-0100',
      emailVerifiedAt: new Date()
    }
  });

  // 3. Upsert Veterinarian User
  const vetUser = await prisma.user.upsert({
    where: { email: 'vet@vetvision.ai' },
    update: {
      passwordHash: vetPasswordHash,
      role: UserRole.VETERINARIAN,
      firstName: 'Marcus',
      lastName: 'Vance'
    },
    create: {
      email: 'vet@vetvision.ai',
      passwordHash: vetPasswordHash,
      role: UserRole.VETERINARIAN,
      firstName: 'Marcus',
      lastName: 'Vance',
      phone: '+1-555-0199',
      emailVerifiedAt: new Date()
    }
  });

  // Upsert Vet Profile
  await prisma.veterinarianProfile.upsert({
    where: { userId: vetUser.id },
    update: {
      licenseNumber: 'VET-TX-987654',
      specialization: 'Large Animal & Bovine Dermatology',
      experienceYears: 12,
      clinicName: 'Lone Star Veterinary Medical Center',
      clinicAddress: '1200 Lone Star Pkwy, Austin, TX 78701',
      latitude: 30.2672,
      longitude: -97.7431,
      serviceRadiusKm: 60.0,
      isAvailable: true,
      acceptingConsultations: true,
      isDemo: false,
      bio: 'Board-certified veterinary practitioner specializing in cattle epidemiology and dermatological pathology.',
      verificationStatus: VetVerificationStatus.VERIFIED
    },
    create: {
      userId: vetUser.id,
      licenseNumber: 'VET-TX-987654',
      specialization: 'Large Animal & Bovine Dermatology',
      experienceYears: 12,
      clinicName: 'Lone Star Veterinary Medical Center',
      clinicAddress: '1200 Lone Star Pkwy, Austin, TX 78701',
      latitude: 30.2672,
      longitude: -97.7431,
      serviceRadiusKm: 60.0,
      isAvailable: true,
      acceptingConsultations: true,
      isDemo: false,
      bio: 'Board-certified veterinary practitioner specializing in cattle epidemiology and dermatological pathology.',
      verificationStatus: VetVerificationStatus.VERIFIED
    }
  });

  // 3b. Upsert Clearly Labelled DEMO Veterinarians (Academic Demonstration)
  const demoVetsData = [
    {
      email: 'demovet1@vetvision.ai',
      firstName: 'Elena',
      lastName: 'Rostova (DEMO)',
      phone: '+1-555-0301',
      licenseNumber: 'DEMO-ACADEMIC-001',
      specialization: 'Bovine Dermatology & Cattle Pathology',
      experienceYears: 8,
      clinicName: 'Hill Country Demo Veterinary Care [DEMO]',
      clinicAddress: '450 Ranch Road 620, Austin, TX 78734',
      latitude: 30.3621,
      longitude: -97.9254,
      serviceRadiusKm: 50.0,
      bio: '[ACADEMIC DEMO RECORD] Sample profile for testing geospatial matching and priority scheduling.'
    },
    {
      email: 'demovet2@vetvision.ai',
      firstName: 'James',
      lastName: 'Thornton (DEMO)',
      phone: '+1-555-0302',
      licenseNumber: 'DEMO-ACADEMIC-002',
      specialization: 'Large Animal Epidemic Management',
      experienceYears: 15,
      clinicName: 'Thornton Livestock Demo Clinic [DEMO]',
      clinicAddress: '8900 South Congress Ave, Austin, TX 78745',
      latitude: 30.1985,
      longitude: -97.7782,
      serviceRadiusKm: 75.0,
      bio: '[ACADEMIC DEMO RECORD] Sample profile for testing geospatial matching and priority scheduling.'
    },
    {
      email: 'demovet3@vetvision.ai',
      firstName: 'Amara',
      lastName: 'Okafor (DEMO)',
      phone: '+1-555-0303',
      licenseNumber: 'DEMO-ACADEMIC-003',
      specialization: 'Emergency Herd Triage & Cutaneous Lesions',
      experienceYears: 6,
      clinicName: 'Capital Area Demo Animal Care [DEMO]',
      clinicAddress: '1600 Airport Blvd, Austin, TX 78702',
      latitude: 30.2789,
      longitude: -97.7012,
      serviceRadiusKm: 40.0,
      bio: '[ACADEMIC DEMO RECORD] Sample profile for testing geospatial matching and priority scheduling.'
    }
  ];

  for (const dv of demoVetsData) {
    const dUser = await prisma.user.upsert({
      where: { email: dv.email },
      update: {
        passwordHash: vetPasswordHash,
        role: UserRole.VETERINARIAN,
        firstName: dv.firstName,
        lastName: dv.lastName,
        phone: dv.phone
      },
      create: {
        email: dv.email,
        passwordHash: vetPasswordHash,
        role: UserRole.VETERINARIAN,
        firstName: dv.firstName,
        lastName: dv.lastName,
        phone: dv.phone,
        emailVerifiedAt: new Date()
      }
    });

    await prisma.veterinarianProfile.upsert({
      where: { userId: dUser.id },
      update: {
        licenseNumber: dv.licenseNumber,
        specialization: dv.specialization,
        experienceYears: dv.experienceYears,
        clinicName: dv.clinicName,
        clinicAddress: dv.clinicAddress,
        latitude: dv.latitude,
        longitude: dv.longitude,
        serviceRadiusKm: dv.serviceRadiusKm,
        isAvailable: true,
        acceptingConsultations: true,
        isDemo: true,
        bio: dv.bio,
        verificationStatus: VetVerificationStatus.VERIFIED
      },
      create: {
        userId: dUser.id,
        licenseNumber: dv.licenseNumber,
        specialization: dv.specialization,
        experienceYears: dv.experienceYears,
        clinicName: dv.clinicName,
        clinicAddress: dv.clinicAddress,
        latitude: dv.latitude,
        longitude: dv.longitude,
        serviceRadiusKm: dv.serviceRadiusKm,
        isAvailable: true,
        acceptingConsultations: true,
        isDemo: true,
        bio: dv.bio,
        verificationStatus: VetVerificationStatus.VERIFIED
      }
    });
  }

  // 4. Upsert Owner User
  const ownerUser = await prisma.user.upsert({
    where: { email: 'owner@vetvision.ai' },
    update: {
      passwordHash: ownerPasswordHash,
      role: UserRole.OWNER,
      firstName: 'John',
      lastName: 'Dutton'
    },
    create: {
      email: 'owner@vetvision.ai',
      passwordHash: ownerPasswordHash,
      role: UserRole.OWNER,
      firstName: 'John',
      lastName: 'Dutton',
      phone: '+1-555-0123',
      emailVerifiedAt: new Date()
    }
  });

  // 5. Seed Animals for Owner (Idempotent)
  let bella = await prisma.animal.findFirst({
    where: { ownerId: ownerUser.id, identificationNumber: 'RFID-982000412389102' }
  });
  if (!bella) {
    bella = await prisma.animal.create({
      data: {
        ownerId: ownerUser.id,
        name: 'Bella',
        species: AnimalSpecies.CATTLE,
        breed: 'Holstein Friesian',
        sex: AnimalSex.FEMALE,
        dateOfBirth: new Date('2023-03-15'),
        weight: 580.5,
        color: 'Black and White',
        identificationNumber: 'RFID-982000412389102',
        notes: 'High-yield dairy heifer. Monitored for skin nodules on lateral neck.'
      }
    });
  }

  let apollo = await prisma.animal.findFirst({
    where: { ownerId: ownerUser.id, identificationNumber: 'RFID-982000554129841' }
  });
  if (!apollo) {
    apollo = await prisma.animal.create({
      data: {
        ownerId: ownerUser.id,
        name: 'Apollo',
        species: AnimalSpecies.CATTLE,
        breed: 'Angus',
        sex: AnimalSex.MALE,
        dateOfBirth: new Date('2022-08-10'),
        weight: 810.0,
        color: 'Solid Black',
        identificationNumber: 'RFID-982000554129841',
        notes: 'Breeding bull in pasture 4. Routine checkups normal.'
      }
    });
  }

  let maxDog = await prisma.animal.findFirst({
    where: { ownerId: ownerUser.id, identificationNumber: 'CHIP-981020004912' }
  });
  if (!maxDog) {
    maxDog = await prisma.animal.create({
      data: {
        ownerId: ownerUser.id,
        name: 'Max',
        species: AnimalSpecies.DOG,
        breed: 'Border Collie',
        sex: AnimalSex.MALE_NEUTERED,
        dateOfBirth: new Date('2021-05-20'),
        weight: 22.4,
        color: 'Black and White',
        identificationNumber: 'CHIP-981020004912',
        notes: 'Active working ranch dog. Up-to-date on rabies and DHPP.'
      }
    });
  }

  // Deduplicate any legacy duplicate animals created by previous non-idempotent seed runs
  const duplicateAnimals = await prisma.animal.findMany({
    where: {
      ownerId: ownerUser.id,
      identificationNumber: { in: ['RFID-982000412389102', 'RFID-982000554129841', 'CHIP-981020004912'] },
      id: { notIn: [bella.id, apollo.id, maxDog.id] }
    }
  });
  for (const dup of duplicateAnimals) {
    await prisma.animal.delete({ where: { id: dup.id } }).catch(() => {});
  }

  // 6. Seed Health Records (Idempotent)
  const existingRecord = await prisma.healthRecord.findFirst({
    where: { animalId: bella.id, title: 'Initial Cutaneous Evaluation - Neck Nodules' }
  });
  if (!existingRecord) {
    await prisma.healthRecord.create({
      data: {
        animalId: bella.id,
        recordedBy: vetUser.id,
        recordType: RecordType.SKIN_LESION,
        title: 'Initial Cutaneous Evaluation - Neck Nodules',
        description: 'Localized firm, circumscribed nodules observed on the left lateral neck and shoulder region. No pyrexia detected at time of exam.',
        diagnosis: 'Suspected mild cutaneous viral eruption; differential includes early Lumpy Skin Disease.',
        treatment: 'Isolate from primary herd, administer prophylactic antipyretic if temperature exceeds 39.5C, follow up with imaging scan.',
        recordedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      }
    });
  }

  // 7. Seed Vaccinations (Idempotent)
  const existingBellaVac = await prisma.vaccination.findFirst({
    where: { animalId: bella.id, vaccineName: 'Lumpy Skin Disease Live Attenuated Vaccine (Neethling Strain)' }
  });
  if (!existingBellaVac) {
    await prisma.vaccination.create({
      data: {
        animalId: bella.id,
        vaccineName: 'Lumpy Skin Disease Live Attenuated Vaccine (Neethling Strain)',
        administeredDate: new Date('2024-04-10'),
        nextDueDate: new Date('2025-04-10'),
        dose: '2.0 mL Subcutaneous',
        veterinarianId: vetUser.id,
        notes: 'Annual booster administered without adverse reaction.'
      }
    });
  }

  const existingMaxVac = await prisma.vaccination.findFirst({
    where: { animalId: maxDog.id, vaccineName: 'Rabies 3-Year & DHPP-L4' }
  });
  if (!existingMaxVac) {
    await prisma.vaccination.create({
      data: {
        animalId: maxDog.id,
        vaccineName: 'Rabies 3-Year & DHPP-L4',
        administeredDate: new Date('2024-06-01'),
        nextDueDate: new Date('2027-06-01'),
        dose: '1.0 mL Subcutaneous',
        veterinarianId: vetUser.id,
        notes: 'Rabies certificate #TX-2024-8819 issued.'
      }
    });
  }

  // 8. Seed Medications (Idempotent)
  const existingMed = await prisma.medication.findFirst({
    where: { animalId: bella.id, name: 'Flunixin Meglumine' }
  });
  if (!existingMed) {
    await prisma.medication.create({
      data: {
        animalId: bella.id,
        prescribedBy: vetUser.id,
        name: 'Flunixin Meglumine',
        dosage: '2.2 mg/kg',
        frequency: 'Once daily IV for 3 days',
        startDate: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
        endDate: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        instructions: 'Administer slow intravenous injection. Observe milk withholding period of 36 hours.',
        status: MedicationStatus.COMPLETED
      }
    });
  }

  // 9. Seed Model Versions
  await prisma.modelVersion.upsert({
    where: { version: 'lsd-efficientnetb0-v1.0.0' },
    update: {
      status: ModelStatus.ACTIVE
    },
    create: {
      name: 'Lumpy Skin Disease EfficientNet-B0 (Production ONNX)',
      version: 'lsd-efficientnetb0-v1.0.0',
      framework: ModelFramework.ONNX,
      artifactUri: 'services/ai/models/efficientnetb0_lsd_v1.onnx',
      modelSizeBytes: 16035557,
      inputWidth: 224,
      inputHeight: 224,
      accuracy: 0.9054,
      precision: 0.8422,
      recall: 0.8261,
      f1Score: 0.8335,
      validationDataset: 'Leakage-Controlled LSD Dataset Split (Test n=148)',
      status: ModelStatus.ACTIVE,
      notes: 'Optimized ONNX Runtime deployment model trained on verified bovine lesions for 3-class screening: Normal, Mild, Severe.'
    }
  });

  await prisma.modelVersion.upsert({
    where: { version: 'lsd-resnet50-v1.0.0' },
    update: {
      status: ModelStatus.ARCHIVED
    },
    create: {
      name: 'Lumpy Skin Disease ResNet-50 Baseline',
      version: 'lsd-resnet50-v1.0.0',
      framework: ModelFramework.PYTORCH,
      artifactUri: 'models/lsd_resnet50_v1.0.0.pt',
      modelSizeBytes: 98200000,
      inputWidth: 224,
      inputHeight: 224,
      accuracy: 0.912,
      precision: 0.894,
      recall: 0.925,
      f1Score: 0.909,
      validationDataset: 'BovineDerm-LSD-Val-2024 (n=1200)',
      status: ModelStatus.ARCHIVED,
      notes: 'Historical baseline CNN model for reference.'
    }
  });

  // 10. Seed Scans, AI Predictions & Intelligent Screening Reports
  const modelVer = await prisma.modelVersion.findUnique({
    where: { version: 'lsd-efficientnetb0-v1.0.0' }
  });

  // Bella's Scan (Mild)
  let bellaAsset = await prisma.fileAsset.findFirst({
    where: { storageKey: '0fa7f247-a87e-4d18-b28a-c71478ee26b7.jpg' }
  });
  if (!bellaAsset) {
    bellaAsset = await prisma.fileAsset.create({
      data: {
        ownerId: ownerUser.id,
        storageKey: '0fa7f247-a87e-4d18-b28a-c71478ee26b7.jpg',
        originalFilename: 'bella_lateral_neck_lesion.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 60895,
        checksum: 'sha256-demo-bella-0fa7f'
      }
    });
  }

  let bellaScan = await prisma.scan.findFirst({
    where: { animalId: bella.id }
  });
  if (!bellaScan) {
    bellaScan = await prisma.scan.create({
      data: {
        animalId: bella.id,
        uploadedBy: ownerUser.id,
        fileAssetId: bellaAsset.id,
        bodyPart: 'Lateral Neck / Shoulder',
        status: ScanStatus.COMPLETED,
        modelVersionId: modelVer?.id,
        completedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
        ownerSymptoms: {
          symptoms: ['mild_swelling'],
          symptomNotes: 'Three firm circumscribed nodules noticed on left neck, heifer alert and feeding.',
          durationDays: 3
        }
      }
    });

    await prisma.prediction.create({
      data: {
        scanId: bellaScan.id,
        modelVersionId: modelVer?.id,
        predictedClass: PredictedClass.MILD,
        confidence: 0.884,
        normalProbability: 0.076,
        mildProbability: 0.884,
        severeProbability: 0.040,
        inferenceTimeMs: 42.5,
        status: PredictionStatus.AVAILABLE
      }
    });

    await prisma.screeningReport.create({
      data: {
        reportNumber: 'REP-20261104-BEL1',
        scanId: bellaScan.id,
        animalId: bella.id,
        priorityLevel: ScreeningPriority.MODERATE,
        priorityScore: 35,
        priorityReasons: [
          'AI image analysis classified cutaneous patterns as MILD localized eruptions with 88.4% model confidence (+25 pts).',
          'Localized circumscribed cutaneous nodules on lateral neck (+10 pts).'
        ],
        ownerSymptoms: {
          symptoms: ['mild_swelling'],
          symptomNotes: 'Three firm circumscribed nodules noticed on left neck, heifer alert and feeding.',
          durationDays: 3
        },
        summary: 'Moderate priority screening. Localized circumscribed nodules detected characteristic of early stage viral dermatitis.',
        recommendedAction: 'Request a veterinary consultation within 48 to 72 hours. Maintain paddock isolation and monitor daily milk production.',
        clinicalDisclaimer: 'AI-ASSISTED SCREENING REPORT & TRIAGE NOTICE: This automated screening serves as preliminary clinical decision support and is NOT a veterinary diagnosis.',
        historicalComparison: {
          previousScansCount: 0,
          trend: 'Baseline screening examination'
        }
      }
    });
  }

  // Apollo's Scan (Severe / Urgent Review)
  let apolloAsset = await prisma.fileAsset.findFirst({
    where: { storageKey: '29f2ad48-d219-4b37-ad59-9c120513b6b9.jpg' }
  });
  if (!apolloAsset) {
    apolloAsset = await prisma.fileAsset.create({
      data: {
        ownerId: ownerUser.id,
        storageKey: '29f2ad48-d219-4b37-ad59-9c120513b6b9.jpg',
        originalFilename: 'apollo_acute_lesion_spread.jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 60895,
        checksum: 'sha256-demo-apollo-29f2a'
      }
    });
  }

  let apolloScan = await prisma.scan.findFirst({
    where: { animalId: apollo.id }
  });
  if (!apolloScan) {
    apolloScan = await prisma.scan.create({
      data: {
        animalId: apollo.id,
        uploadedBy: ownerUser.id,
        fileAssetId: apolloAsset.id,
        bodyPart: 'Torso / Lateral Flank',
        status: ScanStatus.COMPLETED,
        modelVersionId: modelVer?.id,
        completedAt: new Date(Date.now() - 4 * 60 * 60 * 1000),
        ownerSymptoms: {
          symptoms: ['inability_to_stand', 'rapid_deterioration', 'high_fever'],
          symptomNotes: 'Bull became recumbent this morning, multiple ulcerated bleeding nodules across flank.',
          durationDays: 1
        }
      }
    });

    await prisma.prediction.create({
      data: {
        scanId: apolloScan.id,
        modelVersionId: modelVer?.id,
        predictedClass: PredictedClass.SEVERE,
        confidence: 0.941,
        normalProbability: 0.012,
        mildProbability: 0.047,
        severeProbability: 0.941,
        inferenceTimeMs: 48.1,
        status: PredictionStatus.AVAILABLE
      }
    });

    await prisma.screeningReport.create({
      data: {
        reportNumber: 'REP-20261104-APO2',
        scanId: apolloScan.id,
        animalId: apollo.id,
        priorityLevel: ScreeningPriority.URGENT_REVIEW,
        priorityScore: 95,
        priorityReasons: [
          'AI image analysis classified cutaneous patterns as SEVERE with 94.1% model confidence (+45 pts).',
          'CRITICAL WARNING FLAG: Owner reported systemic sign "inability to stand" (+40 pts).',
          'Acute rapid progression and pyrexia noted (+10 pts).'
        ],
        ownerSymptoms: {
          symptoms: ['inability_to_stand', 'rapid_deterioration', 'high_fever'],
          symptomNotes: 'Bull became recumbent this morning, multiple ulcerated bleeding nodules across flank.',
          durationDays: 1
        },
        summary: 'Urgent veterinary triage recommended. Patient exhibits systemic warning signs and widespread acute eruptive lesions.',
        recommendedAction: 'Contact a licensed veterinarian or emergency veterinary clinic immediately. Maintain sternal recumbency, provide deep bedding, and monitor hydration.',
        clinicalDisclaimer: 'AI-ASSISTED SCREENING REPORT & TRIAGE NOTICE: Automated clinical decision support tool. Urgent physical examination required.',
        historicalComparison: {
          previousScansCount: 0,
          trend: 'Acute onset evaluation'
        }
      }
    });
  }

  // 11. Seed Consultations with Priority Levels (Idempotent)
  let consultation = await prisma.consultation.findFirst({
    where: {
      animalId: bella.id,
      ownerId: ownerUser.id,
      subject: 'Review of neck lesion nodule progression'
    }
  });
  if (!consultation) {
    consultation = await prisma.consultation.create({
      data: {
        animalId: bella.id,
        scanId: bellaScan?.id || null,
        ownerId: ownerUser.id,
        veterinarianId: vetUser.id,
        subject: 'Review of neck lesion nodule progression',
        description: 'Noticed three new circumscribed bumps appearing near the left shoulder over the weekend. Seeking clinical review.',
        status: ConsultationStatus.IN_PROGRESS,
        priority: ScreeningPriority.MODERATE,
        scheduledAt: new Date(Date.now() + 24 * 60 * 60 * 1000)
      }
    });

    await prisma.clinicalNote.create({
      data: {
        consultationId: consultation.id,
        veterinarianId: vetUser.id,
        presentingConcern: 'Three circumscribed bumps near left shoulder',
        historyObservations: 'Reported by owner over the weekend; alert and eating normally.',
        examinationFindings: 'Multiple 1-2 cm firm cutaneous nodules on lateral neck and left shoulder.',
        assessment: 'Presumptive localized Lumpy Skin Disease (Mild)',
        recommendations: 'Continue paddock B isolation. Clean water trough daily. Monitor rectal temperature morning and evening.',
        followUpDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        followUpInstructions: 'Report immediately if nodule diameter exceeds 3 cm or pyrexia develops.',
        isOwnerVisible: true
      }
    });

    await prisma.consultationMessage.create({
      data: {
        consultationId: consultation.id,
        senderId: ownerUser.id,
        message: 'Hello Dr. Vance, I uploaded a scan of the shoulder area taken this morning. Please let me know your thoughts on the lesion count.'
      }
    });

    await prisma.consultationMessage.create({
      data: {
        consultationId: consultation.id,
        senderId: vetUser.id,
        message: 'Hello John, I have received the consultation request and examined the scan. Clinical evaluation has been recorded.'
      }
    });
  } else {
    await prisma.consultation.update({
      where: { id: consultation.id },
      data: {
        scanId: bellaScan?.id || consultation.scanId,
        priority: ScreeningPriority.MODERATE
      }
    });
  }

  // Apollo's Urgent Consultation in Queue
  let apolloConsultation = await prisma.consultation.findFirst({
    where: {
      animalId: apollo.id,
      ownerId: ownerUser.id,
      subject: 'URGENT: Breeding bull recumbent with widespread lesions'
    }
  });
  if (!apolloConsultation) {
    apolloConsultation = await prisma.consultation.create({
      data: {
        animalId: apollo.id,
        scanId: apolloScan?.id || null,
        ownerId: ownerUser.id,
        veterinarianId: null, // In intake queue for available vets to claim!
        subject: 'URGENT: Breeding bull recumbent with widespread lesions',
        description: 'Apollo went down this morning and is unable to rise. Diffuse ulcerated skin lesions spreading across body. Urgent assistance needed.',
        status: ConsultationStatus.REQUESTED,
        priority: ScreeningPriority.URGENT_REVIEW,
        scheduledAt: null
      }
    });
  }

  console.log('✅ Seed completed successfully!');
  console.log('--------------------------------------------------');
  console.log('Development Credentials:');
  console.log('  Admin:  admin@vetvision.ai / DevAdmin123!');
  console.log('  Vet:    vet@vetvision.ai   / DevVet123!');
  console.log('  Owner:  owner@vetvision.ai / DevOwner123!');
  console.log('--------------------------------------------------');
}

main()
  .catch((e) => {
    console.error('❌ Error during seed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
