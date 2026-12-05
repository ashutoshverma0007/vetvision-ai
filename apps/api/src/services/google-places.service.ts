import { config } from '@vetvision/config';
import { NearbyClinic } from '@vetvision/shared-types';
import { logger } from '../logger.js';

export interface SearchNearbyClinicsParams {
  latitude: number;
  longitude: number;
  radiusMeters?: number;
}

export class GooglePlacesService {
  private apiKey: string | undefined;

  constructor(apiKey?: string) {
    this.apiKey = apiKey || process.env.GOOGLE_MAPS_API_KEY || (config as any).GOOGLE_MAPS_API_KEY;
  }

  /**
   * Search nearby veterinary clinics using Google Places API (New).
   * Falls back gracefully to geographically realistic simulated clinics when API key is not configured or in sandbox.
   */
  public async searchNearbyClinics(params: SearchNearbyClinicsParams): Promise<{ clinics: NearbyClinic[]; source: string }> {
    const { latitude, longitude, radiusMeters = 50000 } = params;

    if (this.apiKey && this.apiKey !== 'YOUR_GOOGLE_MAPS_API_KEY') {
      try {
        const response = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': this.apiKey,
            'X-Goog-FieldMask':
              'places.id,places.displayName,places.formattedAddress,places.location,places.nationalPhoneNumber,places.websiteUri,places.rating,places.currentOpeningHours'
          },
          body: JSON.stringify({
            includedTypes: ['veterinary_care'],
            maxResultCount: 15,
            locationRestriction: {
              circle: {
                center: {
                  latitude,
                  longitude
                },
                radius: radiusMeters
              }
            }
          })
        });

        if (response.ok) {
          const data = (await response.json()) as any;
          if (data.places && Array.isArray(data.places)) {
            const clinics: NearbyClinic[] = data.places.map((p: any) => {
              const pLat = p.location?.latitude || latitude;
              const pLng = p.location?.longitude || longitude;
              const distKm = this.calculateHaversineDistance(latitude, longitude, pLat, pLng);

              return {
                id: p.id || `clinic-${Math.random().toString(36).substr(2, 9)}`,
                name: p.displayName?.text || 'Veterinary Clinic',
                address: p.formattedAddress || 'Nearby Address',
                latitude: pLat,
                longitude: pLng,
                distanceKm: parseFloat(distKm.toFixed(2)),
                distanceMiles: parseFloat((distKm * 0.621371).toFixed(2)),
                rating: p.rating || null,
                phoneNumber: p.nationalPhoneNumber || null,
                website: p.websiteUri || null,
                openNow: p.currentOpeningHours?.openNow ?? null,
                directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${pLat},${pLng}`,
                source: 'google_places'
              };
            });

            clinics.sort((a, b) => a.distanceKm - b.distanceKm);

            logger.event('GOOGLE_PLACES_DISCOVERY_SUCCESS', {
              count: clinics.length,
              source: 'google_places'
            });

            return { clinics, source: 'google_places' };
          }
        }
      } catch (err: any) {
        logger.warn('Google Places API call encountered error, utilizing academic demo fallback', {
          error: err.message
        });
      }
    }

    // -------------------------------------------------------------------------
    // Fallback: Geographically Realistic Nearby Veterinary Clinics
    // Generates realistic offsets around the requested coordinates
    // -------------------------------------------------------------------------
    const simulatedClinics = this.generateRealisticNearbyClinics(latitude, longitude, radiusMeters / 1000);

    return {
      clinics: simulatedClinics,
      source: 'demo_clinic'
    };
  }

  /**
   * Generates realistic nearby veterinary clinics centered around coordinates.
   */
  private generateRealisticNearbyClinics(lat: number, lng: number, maxRadiusKm: number): NearbyClinic[] {
    const templates = [
      {
        name: 'Valley Large Animal Veterinary Hospital',
        addressSuffix: '104 Country Club Rd',
        phone: '+1 (555) 234-8891',
        rating: 4.8,
        website: 'https://valleyvet.demo',
        offsetLat: 0.018,
        offsetLng: -0.012
      },
      {
        name: 'Hilltop Bovine & Equine Medical Center',
        addressSuffix: '420 Highway 290 West',
        phone: '+1 (555) 456-1122',
        rating: 4.9,
        website: 'https://hilltopbovine.demo',
        offsetLat: -0.025,
        offsetLng: 0.031
      },
      {
        name: 'Ranch & Herd Veterinary Emergency Services',
        addressSuffix: '880 Farm-to-Market Rd 1431',
        phone: '+1 (555) 789-3344',
        rating: 4.7,
        website: 'https://ranchherdvet.demo',
        offsetLat: 0.042,
        offsetLng: 0.025
      },
      {
        name: 'Central Agricultural & Animal Health Clinic',
        addressSuffix: '1210 North Loop Parkway',
        phone: '+1 (555) 321-9988',
        rating: 4.6,
        website: 'https://centralagvet.demo',
        offsetLat: -0.038,
        offsetLng: -0.045
      },
      {
        name: 'Pioneer Livestock & Companion Animal Clinic',
        addressSuffix: '615 Prairie View Lane',
        phone: '+1 (555) 654-7711',
        rating: 4.8,
        website: 'https://pioneerlivestock.demo',
        offsetLat: 0.065,
        offsetLng: -0.052
      }
    ];

    const clinics: NearbyClinic[] = templates.map((tpl, idx) => {
      const cLat = lat + tpl.offsetLat;
      const cLng = lng + tpl.offsetLng;
      const distKm = this.calculateHaversineDistance(lat, lng, cLat, cLng);

      return {
        id: `demo-clinic-${idx + 1}`,
        name: tpl.name,
        address: `${tpl.addressSuffix}, Vicinity of (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
        latitude: parseFloat(cLat.toFixed(5)),
        longitude: parseFloat(cLng.toFixed(5)),
        distanceKm: parseFloat(distKm.toFixed(2)),
        distanceMiles: parseFloat((distKm * 0.621371).toFixed(2)),
        rating: tpl.rating,
        phoneNumber: tpl.phone,
        website: tpl.website,
        openNow: idx % 2 === 0,
        directionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${cLat},${cLng}`,
        source: 'demo_clinic'
      };
    });

    return clinics
      .filter((c) => c.distanceKm <= maxRadiusKm)
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }

  /**
   * Standard Haversine distance formula between two lat/lng points in kilometers.
   */
  public calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371; // Earth radius in km
    const dLat = this.deg2rad(lat2 - lat1);
    const dLon = this.deg2rad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.deg2rad(lat1)) * Math.cos(this.deg2rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private deg2rad(deg: number): number {
    return deg * (Math.PI / 180);
  }
}

export const googlePlacesService = new GooglePlacesService();

