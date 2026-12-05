import { describe, it, expect } from 'vitest';
import { googlePlacesService } from '../src/services/google-places.service.js';
import { veterinarianMatchingService } from '../src/services/veterinarian-matching.service.js';

describe('Veterinarian Matching & Haversine Distance Calculations', () => {
  it('1. Calculates accurate Haversine distance between two points', () => {
    // Austin Downtown (30.2672, -97.7431) to Round Rock (30.5083, -97.6789) ~ 27.5 km
    const dist = googlePlacesService.calculateHaversineDistance(
      30.2672,
      -97.7431,
      30.5083,
      -97.6789
    );

    expect(dist).toBeGreaterThan(25);
    expect(dist).toBeLessThan(30);
  });

  it('2. Zero distance for identical coordinates', () => {
    const dist = googlePlacesService.calculateHaversineDistance(
      30.2672,
      -97.7431,
      30.2672,
      -97.7431
    );

    expect(dist).toBe(0);
  });

  it('3. Generates realistic nearby veterinary clinics with valid Google Directions URLs', async () => {
    const result = await googlePlacesService.searchNearbyClinics({
      latitude: 30.2672,
      longitude: -97.7431,
      radiusMeters: 50000
    });

    expect(result.clinics.length).toBeGreaterThan(0);
    for (const clinic of result.clinics) {
      expect(clinic.name).toBeDefined();
      expect(clinic.address).toBeDefined();
      expect(clinic.distanceKm).toBeGreaterThan(0);
      expect(clinic.directionsUrl).toContain('https://www.google.com/maps/dir/?api=1&destination=');
    }
  });

  it('4. Distinguishes Demo Veterinarians from verified registered practitioners', async () => {
    const vets = await veterinarianMatchingService.findAndRankVeterinarians({
      latitude: 30.2672,
      longitude: -97.7431,
      radiusKm: 100,
      includeDemo: true
    });

    expect(vets.length).toBeGreaterThan(0);
    const demoVets = vets.filter((v) => v.isDemo);
    const realVets = vets.filter((v) => !v.isDemo);

    expect(demoVets.length).toBeGreaterThan(0);
    for (const dv of demoVets) {
      expect(dv.bio).toContain('[ACADEMIC DEMO RECORD]');
    }

    if (realVets.length > 0) {
      expect(realVets[0].isDemo).toBe(false);
    }
  });
});

