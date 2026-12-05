import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../prisma.js';
import { veterinarianMatchingService } from '../services/veterinarian-matching.service.js';
import { googlePlacesService } from '../services/google-places.service.js';
import { authenticateSession } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { findVetsQuerySchema, nearbyClinicsQuerySchema, updateVetProfileSchema } from '@vetvision/validation';
import { UserRole, VetVerificationStatus } from '@vetvision/shared-types';
import { NotFoundError } from '../errors.js';
import { logger } from '../logger.js';

export const veterinarianRouter = Router();

// GET /api/v1/veterinarians/match (Geospatially ranked registered veterinarians)
veterinarianRouter.get('/match', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = findVetsQuerySchema.parse(req.query);

    let animalSpecies: string | undefined;
    if (query.animalId) {
      const animal = await prisma.animal.findUnique({
        where: { id: query.animalId },
        select: { species: true }
      });
      if (animal) {
        animalSpecies = animal.species;
      }
    }

    const veterinarians = await veterinarianMatchingService.findAndRankVeterinarians({
      latitude: query.latitude,
      longitude: query.longitude,
      radiusKm: query.radiusKm,
      specialization: query.specialization,
      animalSpecies,
      includeDemo: query.includeDemo
    });

    res.status(200).json({ success: true, data: { veterinarians } });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/veterinarians/nearby-clinics (Google Places API / fallback clinic discovery)
veterinarianRouter.get('/nearby-clinics', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = nearbyClinicsQuerySchema.parse(req.query);
    const result = await googlePlacesService.searchNearbyClinics({
      latitude: query.latitude,
      longitude: query.longitude,
      radiusMeters: query.radiusMeters
    });

    res.status(200).json({
      success: true,
      data: {
        clinics: result.clinics,
        source: result.source
      }
    });
  } catch (error) {
    next(error);
  }
});

// PUT /api/v1/veterinarians/profile (Authenticated Veterinarian Profile & Availability Management)
veterinarianRouter.put(
  '/profile',
  authenticateSession,
  requireRole(UserRole.VETERINARIAN, UserRole.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const input = updateVetProfileSchema.parse(req.body);
      const userId = req.user!.id;

      // Update phone on User model if provided
      if (input.phone !== undefined) {
        await prisma.user.update({
          where: { id: userId },
          data: { phone: input.phone }
        });
      }

      // Update or upsert VeterinarianProfile
      const updatedProfile = await prisma.veterinarianProfile.upsert({
        where: { userId },
        update: {
          licenseNumber: input.licenseNumber,
          specialization: input.specialization,
          experienceYears: input.experienceYears,
          clinicName: input.clinicName,
          clinicAddress: input.clinicAddress,
          bio: input.bio,
          latitude: input.latitude,
          longitude: input.longitude,
          serviceRadiusKm: input.serviceRadiusKm,
          isAvailable: input.isAvailable,
          acceptingConsultations: input.acceptingConsultations
        },
        create: {
          userId,
          licenseNumber: input.licenseNumber || 'PENDING-SUBMISSION',
          specialization: input.specialization || 'General Practice',
          experienceYears: input.experienceYears || 0,
          clinicName: input.clinicName,
          clinicAddress: input.clinicAddress,
          bio: input.bio,
          latitude: input.latitude,
          longitude: input.longitude,
          serviceRadiusKm: input.serviceRadiusKm || 50,
          isAvailable: input.isAvailable ?? true,
          acceptingConsultations: input.acceptingConsultations ?? true,
          verificationStatus: VetVerificationStatus.PENDING
        },
        include: {
          user: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              phone: true
            }
          }
        }
      });

      logger.event('VET_PROFILE_UPDATED', {
        userId,
        isAvailable: updatedProfile.isAvailable,
        acceptingConsultations: updatedProfile.acceptingConsultations
      });

      res.status(200).json({ success: true, data: { veterinarian: updatedProfile } });
    } catch (error) {
      next(error);
    }
  }
);

// GET /api/v1/veterinarians (Public list of verified veterinarians)
veterinarianRouter.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const veterinarians = await prisma.veterinarianProfile.findMany({
      where: { verificationStatus: VetVerificationStatus.VERIFIED },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true
          }
        }
      },
      orderBy: { experienceYears: 'desc' }
    });

    res.status(200).json({ success: true, data: { veterinarians } });
  } catch (error) {
    next(error);
  }
});

// GET /api/v1/veterinarians/:id
veterinarianRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const vetId = req.params.id as string;
    const vet = await prisma.veterinarianProfile.findUnique({
      where: { id: vetId },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true
          }
        }
      }
    });

    if (!vet) {
      throw new NotFoundError('Veterinarian profile not found');
    }

    res.status(200).json({ success: true, data: { veterinarian: vet } });
  } catch (error) {
    next(error);
  }
});
