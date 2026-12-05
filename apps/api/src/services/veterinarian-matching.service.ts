import { prisma } from '../prisma.js';
import { googlePlacesService } from './google-places.service.js';
import { RankedVeterinarian, VetVerificationStatus } from '@vetvision/shared-types';

export interface MatchVeterinariansParams {
  latitude: number;
  longitude: number;
  radiusKm?: number;
  specialization?: string;
  animalSpecies?: string;
  includeDemo?: boolean;
}

export class VeterinarianMatchingService {
  /**
   * Matches and ranks registered VetVision AI veterinarians using multi-factor geospatial heuristics.
   */
  public async findAndRankVeterinarians(params: MatchVeterinariansParams): Promise<RankedVeterinarian[]> {
    const {
      latitude,
      longitude,
      radiusKm = 100,
      specialization,
      animalSpecies,
      includeDemo = true
    } = params;

    // Fetch all veterinarian profiles that have coordinates or are available
    const profiles = await prisma.veterinarianProfile.findMany({
      where: {
        ...(includeDemo ? {} : { isDemo: false })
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

    const rankedList: RankedVeterinarian[] = [];

    for (const profile of profiles) {
      let distKm: number | null = null;
      let distMiles: number | null = null;

      if (profile.latitude !== null && profile.longitude !== null) {
        distKm = googlePlacesService.calculateHaversineDistance(
          latitude,
          longitude,
          profile.latitude,
          profile.longitude
        );
        distMiles = distKm * 0.621371;

        // Skip if outside maximum requested search radius
        if (distKm > radiusKm) {
          continue;
        }
      }

      // Calculate composite match score (0 - 100)
      let score = 50;
      const reasons: string[] = [];

      // Factor 1: Verification Status
      if (profile.verificationStatus === VetVerificationStatus.VERIFIED) {
        score += 25;
        reasons.push('Board-verified veterinarian credential (+25 pts)');
      } else if (profile.verificationStatus === VetVerificationStatus.PENDING) {
        score += 5;
        reasons.push('License verification pending review (+5 pts)');
      }

      // Factor 2: Availability & Accepting Consultations
      if (profile.isAvailable) {
        score += 15;
        reasons.push('Currently marked available (+15 pts)');
      } else {
        score -= 20;
        reasons.push('Currently unavailable (-20 pts)');
      }

      if (profile.acceptingConsultations) {
        score += 10;
        reasons.push('Actively accepting new consultation requests (+10 pts)');
      } else {
        score -= 30;
        reasons.push('Not currently accepting new consultations (-30 pts)');
      }

      // Factor 3: Proximity scoring (closer receives higher points)
      if (distKm !== null) {
        if (distKm <= 15) {
          score += 20;
          reasons.push(`Close proximity (${distKm.toFixed(1)} km) (+20 pts)`);
        } else if (distKm <= 50) {
          score += 10;
          reasons.push(`Within regional radius (${distKm.toFixed(1)} km) (+10 pts)`);
        } else {
          score += 2;
          reasons.push(`Extended distance (${distKm.toFixed(1)} km) (+2 pts)`);
        }
      }

      // Factor 4: Specialization Relevance (Fuzzy match)
      const specLower = (profile.specialization || '').toLowerCase();
      const targetQuery = (specialization || animalSpecies || '').toLowerCase();

      if (targetQuery) {
        if (specLower.includes(targetQuery)) {
          score += 15;
          reasons.push(`Specialization matched "${targetQuery}" (+15 pts)`);
        } else if (
          (targetQuery.includes('cattle') || targetQuery.includes('bovine')) &&
          (specLower.includes('bovine') || specLower.includes('large animal') || specLower.includes('dermatology'))
        ) {
          score += 15;
          reasons.push('Specialization matched bovine/large animal medicine (+15 pts)');
        }
      }

      // Factor 5: Experience
      if (profile.experienceYears >= 10) {
        score += 5;
        reasons.push(`Over 10 years clinical experience (+5 pts)`);
      }

      rankedList.push({
        id: profile.id,
        userId: profile.userId,
        name: `Dr. ${profile.user.firstName} ${profile.user.lastName}`,
        email: profile.user.email,
        phone: profile.user.phone,
        licenseNumber: profile.licenseNumber,
        specialization: profile.specialization,
        experienceYears: profile.experienceYears,
        clinicName: profile.clinicName,
        clinicAddress: profile.clinicAddress,
        latitude: profile.latitude,
        longitude: profile.longitude,
        serviceRadiusKm: profile.serviceRadiusKm,
        distanceKm: distKm !== null ? parseFloat(distKm.toFixed(2)) : null,
        distanceMiles: distMiles !== null ? parseFloat(distMiles.toFixed(2)) : null,
        isAvailable: profile.isAvailable,
        acceptingConsultations: profile.acceptingConsultations,
        verificationStatus: profile.verificationStatus as unknown as VetVerificationStatus,
        isDemo: profile.isDemo,
        bio: profile.bio,
        matchScore: Math.min(100, Math.max(0, score)),
        matchReasons: reasons
      });
    }

    // Sort: Verified and available first, then highest matchScore, then closest distance
    return rankedList.sort((a, b) => {
      // Primary: Accepting consultations
      if (a.acceptingConsultations !== b.acceptingConsultations) {
        return a.acceptingConsultations ? -1 : 1;
      }
      // Secondary: Match score
      if (b.matchScore !== a.matchScore) {
        return (b.matchScore || 0) - (a.matchScore || 0);
      }
      // Tertiary: Distance
      if (a.distanceKm != null && b.distanceKm != null) {
        return a.distanceKm - b.distanceKm;
      }
      return 0;
    });
  }
}

export const veterinarianMatchingService = new VeterinarianMatchingService();
