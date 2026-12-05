import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { NearbyClinic, RankedVeterinarian, VetVerificationStatus, Animal, Scan } from '@vetvision/shared-types';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { Alert, AlertTitle, AlertDescription } from '../../components/ui/Alert';
import { Modal } from '../../components/ui/Modal';
import {
  MapPin,
  Navigation,
  Search,
  Phone,
  Globe,
  Compass,
  Building,
  Stethoscope,
  ShieldCheck,
  Clock,
  Sparkles,
  ExternalLink,
  Sliders,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Info
} from 'lucide-react';

// Preset locations for quick testing & demonstration
const PRESET_LOCATIONS = [
  { name: 'Austin, TX (Central)', lat: 30.2672, lng: -97.7431 },
  { name: 'Dallas, TX', lat: 32.7767, lng: -96.797 },
  { name: 'Houston, TX', lat: 29.7604, lng: -95.3698 },
  { name: 'College Station, TX', lat: 30.628, lng: -96.3344 }
];

export function FindAVetPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const linkedAnimalId = searchParams.get('animalId');
  const linkedScanId = searchParams.get('scanId');

  // User location state (defaults to Austin HQ coordinates)
  const [latitude, setLatitude] = useState<number>(30.2672);
  const [longitude, setLongitude] = useState<number>(-97.7431);
  const [radiusKm, setRadiusKm] = useState<number>(50);
  const [specialization, setSpecialization] = useState<string>('');
  const [locationName, setLocationName] = useState<string>('Austin, TX (Default)');

  // Geolocation states
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [permissionDenied, setPermissionDenied] = useState<boolean>(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  // Data states
  const [clinics, setClinics] = useState<NearbyClinic[]>([]);
  const [vets, setVets] = useState<RankedVeterinarian[]>([]);
  const [clinicsSource, setClinicsSource] = useState<string>('demo_clinic');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Selected item on map
  const [selectedClinic, setSelectedClinic] = useState<NearbyClinic | null>(null);
  const [selectedVet, setSelectedVet] = useState<RankedVeterinarian | null>(null);

  // Consultation request modal state
  const [requestModalOpen, setRequestModalOpen] = useState(false);
  const [targetVet, setTargetVet] = useState<RankedVeterinarian | null>(null);
  const [myAnimals, setMyAnimals] = useState<Animal[]>([]);
  const [selectedAnimalId, setSelectedAnimalId] = useState<string>(linkedAnimalId || '');
  const [consultSubject, setConsultSubject] = useState<string>('Clinical consultation for cutaneous screening');
  const [consultDesc, setConsultDesc] = useState<string>('');
  const [isSubmittingConsult, setIsSubmittingConsult] = useState(false);
  const [consultSuccessMsg, setConsultSuccessMsg] = useState<string | null>(null);

  // Google Maps JS API script loader reference
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const [googleMapLoaded, setGoogleMapLoaded] = useState(false);
  const googleMapInstance = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  // 1. Initial Load of Animals & Location
  useEffect(() => {
    async function loadAnimals() {
      try {
        const res = await api.animals.list();
        setMyAnimals(res.animals);
        if (!selectedAnimalId && res.animals.length > 0) {
          setSelectedAnimalId(res.animals[0].id);
        }
      } catch {
        // Guest or error
      }
    }
    loadAnimals();
  }, []);

  // 2. Fetch Discovery Data (Clinics + Registered Vets)
  const fetchDiscoveryData = async (lat: number, lng: number, rad: number, spec: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const [clinicsRes, vetsRes] = await Promise.all([
        api.veterinarians.nearbyClinics({
          latitude: lat,
          longitude: lng,
          radiusMeters: rad * 1000
        }),
        api.veterinarians.match({
          latitude: lat,
          longitude: lng,
          radiusKm: rad,
          specialization: spec || undefined,
          animalId: linkedAnimalId || undefined,
          includeDemo: true
        })
      ]);

      setClinics(clinicsRes.clinics);
      setClinicsSource(clinicsRes.source);
      setVets(vetsRes.veterinarians);
    } catch (err: any) {
      setError(err.message || 'Failed to discover nearby veterinary services');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDiscoveryData(latitude, longitude, radiusKm, specialization);
  }, [latitude, longitude, radiusKm, specialization]);

  // 3. Browser Geolocation Request
  const handleRequestBrowserLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setLocationError(null);
    setPermissionDenied(false);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const userLat = pos.coords.latitude;
        const userLng = pos.coords.longitude;
        setLatitude(userLat);
        setLongitude(userLng);
        setLocationName(`Current GPS (${userLat.toFixed(3)}, ${userLng.toFixed(3)})`);
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        if (err.code === 1) {
          setPermissionDenied(true);
          setLocationError('Location permission was denied. You can select a preset city or enter coordinates manually below.');
        } else {
          setLocationError(`Unable to retrieve location: ${err.message}. Using default coordinates.`);
        }
      },
      { timeout: 10000, enableHighAccuracy: true }
    );
  };

  // 4. Try loading Google Maps JavaScript API if configured in client environment
  useEffect(() => {
    const apiKey = (import.meta as any).env?.VITE_GOOGLE_MAPS_API_KEY;
    if (!apiKey || apiKey === 'YOUR_GOOGLE_MAPS_API_KEY') {
      // No key supplied; fallback to interactive vector canvas map
      return;
    }

    if ((window as any).google?.maps) {
      setGoogleMapLoaded(true);
      return;
    }

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => setGoogleMapLoaded(true);
    document.head.appendChild(script);
  }, []);

  // Update Google Map instance when available and data changes
  useEffect(() => {
    if (!googleMapLoaded || !mapContainerRef.current || !(window as any).google?.maps) {
      return;
    }

    const google = (window as any).google;
    if (!googleMapInstance.current) {
      googleMapInstance.current = new google.maps.Map(mapContainerRef.current, {
        center: { lat: latitude, lng: longitude },
        zoom: 11,
        mapTypeControl: false,
        streetViewControl: false
      });

      googleMapInstance.current.addListener('click', (e: any) => {
        const clickedLat = e.latLng.lat();
        const clickedLng = e.latLng.lng();
        setLatitude(clickedLat);
        setLongitude(clickedLng);
        setLocationName(`Map Pin (${clickedLat.toFixed(3)}, ${clickedLng.toFixed(3)})`);
      });
    } else {
      googleMapInstance.current.setCenter({ lat: latitude, lng: longitude });
    }

    // Clear old markers
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];

    // User Location marker (Blue pulsing circle)
    const userMarker = new google.maps.Marker({
      position: { lat: latitude, lng: longitude },
      map: googleMapInstance.current,
      title: 'Your Location',
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 8,
        fillColor: '#2563EB',
        fillOpacity: 1,
        strokeWeight: 2,
        strokeColor: '#FFFFFF'
      }
    });
    markersRef.current.push(userMarker);

    // Add Registered Vets markers (Emerald pins)
    vets.forEach((vet) => {
      if (vet.latitude && vet.longitude) {
        const marker = new google.maps.Marker({
          position: { lat: vet.latitude, lng: vet.longitude },
          map: googleMapInstance.current,
          title: vet.name,
          icon: {
            path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
            fillColor: '#059669',
            fillOpacity: 1,
            strokeWeight: 1,
            strokeColor: '#FFFFFF',
            scale: 1.5,
            anchor: new google.maps.Point(12, 22)
          }
        });
        marker.addListener('click', () => {
          setSelectedVet(vet);
          setSelectedClinic(null);
        });
        markersRef.current.push(marker);
      }
    });

    // Add Google Places Clinics markers (Amber/Purple pins)
    clinics.forEach((clinic) => {
      const marker = new google.maps.Marker({
        position: { lat: clinic.latitude, lng: clinic.longitude },
        map: googleMapInstance.current,
        title: clinic.name,
        icon: {
          path: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
          fillColor: '#D97706',
          fillOpacity: 1,
          strokeWeight: 1,
          strokeColor: '#FFFFFF',
          scale: 1.2,
          anchor: new google.maps.Point(12, 22)
        }
      });
      marker.addListener('click', () => {
        setSelectedClinic(clinic);
        setSelectedVet(null);
      });
      markersRef.current.push(marker);
    });
  }, [googleMapLoaded, latitude, longitude, vets, clinics]);

  // Handle consultation submission
  const handleOpenRequestModal = (vet: RankedVeterinarian) => {
    setTargetVet(vet);
    setConsultSubject(`Screening Consultation with ${vet.name}`);
    setConsultDesc(
      linkedScanId
        ? `Requesting clinical review for diagnostic scan ID ${linkedScanId}. Please examine lesion patterns and advise on management.`
        : 'Requesting clinical veterinary evaluation.'
    );
    setConsultSuccessMsg(null);
    setRequestModalOpen(true);
  };

  const handleSubmitConsultation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetVet || !selectedAnimalId) return;

    setIsSubmittingConsult(true);
    try {
      const res = await api.consultations.request({
        animalId: selectedAnimalId,
        scanId: linkedScanId || undefined,
        veterinarianId: targetVet.userId,
        subject: consultSubject,
        description: consultDesc
      });

      setConsultSuccessMsg(
        `Consultation request successfully created and routed to ${targetVet.name}! Status is currently REQUESTED.`
      );
      setTimeout(() => {
        setRequestModalOpen(false);
        navigate(`/consultations/${res.consultation.id}`);
      }, 1500);
    } catch (err: any) {
      alert(err.message || 'Failed to submit consultation request');
    } finally {
      setIsSubmittingConsult(false);
    }
  };

  return (
    <div className="container max-w-7xl py-8 space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 rounded-xl">
              <Compass className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
                Find a Vet & Clinic Discovery
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground">
                Discover nearby physical clinics via Google Places & connect with registered VetVision practitioners
              </p>
            </div>
          </div>
        </div>

        {/* Location Detection Button */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleRequestBrowserLocation}
            disabled={isLocating}
            className="gap-2 border-emerald-600/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
          >
            {isLocating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Navigation className="h-4 w-4" />}
            {isLocating ? 'Acquiring GPS...' : 'Use My Current Location'}
          </Button>
        </div>
      </div>

      {/* Linked Scan Banner (if navigated from a scan) */}
      {linkedScanId && (
        <Alert variant="success" className="border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <AlertTitle className="text-xs font-bold text-emerald-900 dark:text-emerald-200">
            Consultation Context Linked: Scan #{linkedScanId.slice(0, 8)}
          </AlertTitle>
          <AlertDescription className="text-xs text-emerald-800 dark:text-emerald-300">
            Any consultation requested from this page will automatically attach your screening report and lesion photograph so the attending veterinarian can evaluate findings prior to confirmation.
          </AlertDescription>
        </Alert>
      )}

      {/* Permission Denied / Error Warning */}
      {permissionDenied && (
        <Alert variant="warning">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle className="text-xs font-bold uppercase">Browser Location Permission Denied</AlertTitle>
          <AlertDescription className="text-xs">
            {locationError} Select a preset city below or drag/click on the interactive map to set your location.
          </AlertDescription>
        </Alert>
      )}

      {/* Search & Location Bar */}
      <Card className="border border-border">
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm">
            {/* Location selector */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Current Location
              </label>
              <div className="flex gap-2">
                <select
                  value={PRESET_LOCATIONS.find((p) => Math.abs(p.lat - latitude) < 0.05)?.name || 'Custom'}
                  onChange={(e) => {
                    const preset = PRESET_LOCATIONS.find((p) => p.name === e.target.value);
                    if (preset) {
                      setLatitude(preset.lat);
                      setLongitude(preset.lng);
                      setLocationName(preset.name);
                    }
                  }}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs focus:ring-1 focus:ring-emerald-500"
                >
                  {PRESET_LOCATIONS.map((p) => (
                    <option key={p.name} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                  <option value="Custom">Custom: {locationName}</option>
                </select>
              </div>
            </div>

            {/* Search Radius */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Search Radius
              </label>
              <select
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs focus:ring-1 focus:ring-emerald-500"
              >
                <option value={15}>15 kilometers (Nearby)</option>
                <option value={25}>25 kilometers (Regional)</option>
                <option value={50}>50 kilometers (District)</option>
                <option value={100}>100 kilometers (Extended Area)</option>
              </select>
            </div>

            {/* Specialization Filter */}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Specialization Filter
              </label>
              <input
                type="text"
                placeholder="e.g. Bovine, Dermatology, Cattle..."
                value={specialization}
                onChange={(e) => setSpecialization(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-input bg-card text-xs focus:ring-1 focus:ring-emerald-500"
              />
            </div>

            {/* Quick Stats */}
            <div className="flex items-center justify-between md:justify-end gap-3 pt-4 md:pt-0">
              <div className="text-right">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Clinics Discovered</span>
                <span className="font-bold text-foreground text-sm">{clinics.length} Google Places</span>
              </div>
              <div className="text-right pl-3 border-l border-border">
                <span className="text-[10px] text-muted-foreground uppercase font-semibold block">Registered Vets</span>
                <span className="font-bold text-emerald-600 text-sm">{vets.length} Practitioners</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Interactive Map Container */}
      <Card className="overflow-hidden border border-border shadow-sm">
        <CardHeader className="py-2.5 px-4 bg-muted/40 border-b border-border flex flex-row items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <MapPin className="h-4 w-4 text-emerald-600" />
            <span>Interactive Geographic Discovery Map</span>
            <span className="text-muted-foreground font-normal">
              &bull; Center: ({latitude.toFixed(3)}, {longitude.toFixed(3)}) &bull; Radius: {radiusKm} km
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600 inline-block" /> VetVision Practitioner
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-700 dark:text-amber-400">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 inline-block" /> Google Places Clinic
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-600 inline-block" /> You
            </span>
          </div>
        </CardHeader>

        {/* Map Canvas */}
        <div className="relative w-full h-[360px] bg-slate-900 overflow-hidden">
          {/* Real Google Map Element */}
          <div ref={mapContainerRef} className="w-full h-full" />

          {/* Interactive Vector Fallback (when Google Maps API key is not configured) */}
          {!googleMapLoaded && (
            <div className="absolute inset-0 bg-slate-950 flex flex-col items-center justify-center p-6 text-center select-none">
              {/* Decorative Vector Grid & Radar Animation */}
              <div className="absolute inset-0 opacity-15 pointer-events-none bg-[radial-gradient(#10b981_1px,transparent_1px)] [background-size:16px_16px]" />

              <div className="relative z-10 max-w-lg space-y-3">
                <div className="flex items-center justify-center gap-2 text-emerald-400 font-bold text-sm">
                  <Compass className="h-5 w-5 animate-spin" style={{ animationDuration: '8s' }} />
                  <span>Geospatial Radar & Proximity Canvas Active</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Interactive radar centered at <strong>({latitude.toFixed(4)}, {longitude.toFixed(4)})</strong> within a {radiusKm} km radius.
                  Click on any practitioner or clinic card below to view details and request consultations.
                </p>

                {/* Visual Pins Representation on Radar */}
                <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                  <Badge variant="outline" className="border-blue-500/40 text-blue-300 bg-blue-950/40 text-xs">
                    🔵 You: {locationName}
                  </Badge>
                  {vets.slice(0, 3).map((v) => (
                    <Badge
                      key={v.id}
                      variant="outline"
                      className="border-emerald-500/40 text-emerald-300 bg-emerald-950/40 text-xs cursor-pointer hover:bg-emerald-900/50"
                      onClick={() => setSelectedVet(v)}
                    >
                      🟢 {v.name} ({v.distanceKm} km)
                    </Badge>
                  ))}
                  {clinics.slice(0, 2).map((c) => (
                    <Badge
                      key={c.id}
                      variant="outline"
                      className="border-amber-500/40 text-amber-300 bg-amber-950/40 text-xs cursor-pointer hover:bg-amber-900/50"
                      onClick={() => setSelectedClinic(c)}
                    >
                      🟠 {c.name.slice(0, 24)}... ({c.distanceKm} km)
                    </Badge>
                  ))}
                </div>

                <div className="pt-2 text-[10px] text-slate-400">
                  Tip: Provide a <code className="text-emerald-400 font-mono">VITE_GOOGLE_MAPS_API_KEY</code> in environment to render satellite/street Google Tiles directly.
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Two Column Layout: Registered VetVision Vets vs Google Places Clinics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* =================================================================== */}
        {/* COLUMN 1: Registered VetVision AI Veterinarians (Consultation-Ready) */}
        {/* =================================================================== */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-5 w-5 text-emerald-600" />
              <h2 className="text-lg font-bold text-foreground">Registered Veterinarians</h2>
            </div>
            <Badge variant="outline" className="text-xs">
              {vets.length} available
            </Badge>
          </div>

          <p className="text-xs text-muted-foreground">
            Ranked by proximity, availability, specialization, and verification status. Request a digital consultation with full screening history access.
          </p>

          {isLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
            </div>
          ) : vets.length === 0 ? (
            <Card className="p-8 text-center border-dashed">
              <AlertCircleIcon className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm font-semibold text-foreground">No registered veterinarians in this radius</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try expanding your search radius to 50 km or 100 km.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {vets.map((vet) => (
                <Card
                  key={vet.id}
                  className={`border transition-all hover:shadow-md ${
                    selectedVet?.id === vet.id
                      ? 'border-emerald-500 ring-2 ring-emerald-500/20 bg-emerald-50/10'
                      : 'border-border'
                  }`}
                >
                  <CardContent className="p-4 space-y-3">
                    {/* Header */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-base text-foreground">{vet.name}</h3>
                          {vet.verificationStatus === VetVerificationStatus.VERIFIED ? (
                            <Badge variant="success" className="text-[10px] gap-1 px-1.5 py-0">
                              <ShieldCheck className="h-3 w-3" /> Verified
                            </Badge>
                          ) : (
                            <Badge variant="warning" className="text-[10px] gap-1 px-1.5 py-0">
                              <Clock className="h-3 w-3" /> Pending
                            </Badge>
                          )}
                          {vet.isDemo && (
                            <Badge variant="outline" className="text-[10px] border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 font-bold">
                              DEMO
                            </Badge>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {vet.specialization} &bull; {vet.experienceYears} yrs experience
                        </p>
                      </div>

                      {vet.distanceKm !== null && (
                        <div className="text-right">
                          <span className="font-extrabold text-sm text-emerald-600 block">
                            {vet.distanceKm} km
                          </span>
                          <span className="text-[10px] text-muted-foreground">
                            ({vet.distanceMiles} mi)
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Clinic Affiliation & Availability */}
                    <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground pt-1 border-t border-border">
                      <div className="flex items-center gap-1.5 truncate">
                        <Building className="h-3.5 w-3.5 text-muted-foreground flex-shrink-0" />
                        <span className="truncate">{vet.clinicName || 'Private Practice'}</span>
                      </div>
                      <div className="flex items-center justify-end gap-1.5">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            vet.isAvailable && vet.acceptingConsultations
                              ? 'bg-emerald-500'
                              : 'bg-amber-500'
                          }`}
                        />
                        <span className="font-medium text-foreground">
                          {vet.acceptingConsultations ? 'Accepting Cases' : 'Unavailable'}
                        </span>
                      </div>
                    </div>

                    {/* Match Score & Explainability Pills */}
                    {vet.matchReasons && vet.matchReasons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {vet.matchReasons.map((reason, idx) => (
                          <span
                            key={idx}
                            className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium"
                          >
                            ✓ {reason}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Demo Record Notice */}
                    {vet.isDemo && (
                      <p className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/30 p-2 rounded-lg border border-amber-500/20">
                        Sample Profile: Seeded demonstration practitioner for geospatial matching preview.
                      </p>
                    )}

                    {/* CTA Button */}
                    <div className="pt-2 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-muted-foreground font-mono">
                        License: {vet.licenseNumber}
                      </span>
                      <Button
                        size="sm"
                        disabled={!vet.acceptingConsultations}
                        onClick={() => handleOpenRequestModal(vet)}
                        className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold"
                      >
                        <Stethoscope className="h-3.5 w-3.5" />
                        Request Consultation
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        {/* =================================================================== */}
        {/* COLUMN 2: Google Maps Places API Nearby Clinics (Physical Facilities) */}
        {/* =================================================================== */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building className="h-5 w-5 text-amber-600" />
              <h2 className="text-lg font-bold text-foreground">Nearby Veterinary Clinics</h2>
            </div>
            <div className="flex items-center gap-1.5">
              <Badge variant="outline" className="text-[10px] uppercase font-semibold">
                {clinicsSource === 'google_places' ? 'Google Places API' : 'Fallback Sample Clinics'}
              </Badge>
            </div>
          </div>

          <p className="text-xs text-muted-foreground">
            Physical veterinary practices and emergency animal hospitals within {radiusKm} km. Use for in-person examinations, diagnostics, or acute hospital admission.
          </p>

          {isLoading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
            </div>
          ) : clinics.length === 0 ? (
            <Card className="p-8 text-center border-dashed">
              <AlertCircleIcon className="h-8 w-8 text-muted-foreground mx-auto mb-2" />
              <p className="text-sm font-semibold text-foreground">No physical veterinary clinics found</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try widening your search radius to find clinics in adjacent districts.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {clinics.map((clinic) => (
                <Card
                  key={clinic.id}
                  className={`border transition-all hover:shadow-md ${
                    selectedClinic?.id === clinic.id
                      ? 'border-amber-500 ring-2 ring-amber-500/20 bg-amber-50/10'
                      : 'border-border'
                  }`}
                >
                  <CardContent className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-bold text-base text-foreground">{clinic.name}</h3>
                        <p className="text-xs text-muted-foreground mt-0.5">{clinic.address}</p>
                      </div>
                      <div className="text-right">
                        <span className="font-extrabold text-sm text-amber-600 block">
                          {clinic.distanceKm} km
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          ({clinic.distanceMiles} mi)
                        </span>
                      </div>
                    </div>

                    {/* Metadata & Contact Details */}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-1 border-t border-border">
                      {clinic.rating && (
                        <span className="flex items-center gap-1 font-semibold text-amber-600">
                          ★ {clinic.rating.toFixed(1)}
                        </span>
                      )}
                      {clinic.openNow !== null && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${
                            clinic.openNow
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              : 'bg-muted text-muted-foreground'
                          }`}
                        >
                          {clinic.openNow ? 'Open Now' : 'Closed'}
                        </span>
                      )}
                      {clinic.phoneNumber && (
                        <a
                          href={`tel:${clinic.phoneNumber}`}
                          className="flex items-center gap-1 text-foreground hover:text-emerald-600 transition-colors"
                        >
                          <Phone className="h-3 w-3" /> {clinic.phoneNumber}
                        </a>
                      )}
                    </div>

                    {/* Actions: Directions + Website */}
                    <div className="pt-2 flex items-center justify-between gap-2">
                      {clinic.website ? (
                        <a
                          href={clinic.website}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-emerald-600 hover:underline"
                        >
                          <Globe className="h-3.5 w-3.5" /> Visit Website
                        </a>
                      ) : (
                        <span className="text-xs text-muted-foreground">Independent Listing</span>
                      )}

                      <a
                        href={clinic.directionsUrl}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button variant="outline" size="sm" className="gap-1.5 text-xs">
                          <ExternalLink className="h-3.5 w-3.5 text-amber-600" />
                          Google Maps Directions
                        </Button>
                      </a>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Consultation Request Modal */}
      <Modal
        isOpen={requestModalOpen}
        onClose={() => setRequestModalOpen(false)}
        title={targetVet ? `Request Consultation: ${targetVet.name}` : 'Request Consultation'}
      >
        {consultSuccessMsg ? (
          <div className="py-6 text-center space-y-3">
            <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-foreground">{consultSuccessMsg}</p>
            <p className="text-xs text-muted-foreground">Redirecting to consultation thread...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmitConsultation} className="space-y-4 pt-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-muted-foreground mb-1">
                Select Patient Animal
              </label>
              <select
                value={selectedAnimalId}
                onChange={(e) => setSelectedAnimalId(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg border border-input bg-card text-sm focus:ring-2 focus:ring-emerald-500"
              >
                {myAnimals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.species} - {a.breed || 'Unknown breed'})
                  </option>
                ))}
              </select>
            </div>

            {linkedScanId && (
              <div className="p-2.5 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-500/20 text-xs">
                <span className="font-semibold text-emerald-800 dark:text-emerald-200">
                  Attached Screening Report: Scan #{linkedScanId.slice(0, 8)}
                </span>
                <p className="text-muted-foreground text-[11px] mt-0.5">
                  AI classification and owner symptoms will be immediately visible to {targetVet?.name}.
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold uppercase text-muted-foreground mb-1">
                Consultation Subject
              </label>
              <Input
                value={consultSubject}
                onChange={(e) => setConsultSubject(e.target.value)}
                required
                placeholder="Brief reason for consultation..."
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-muted-foreground mb-1">
                Clinical Details & Onset Description
              </label>
              <textarea
                rows={3}
                value={consultDesc}
                onChange={(e) => setConsultDesc(e.target.value)}
                required
                placeholder="Describe observed nodule changes, fever, feeding behavior, or urgency..."
                className="w-full p-3 rounded-lg border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRequestModalOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmittingConsult}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2 font-semibold"
              >
                {isSubmittingConsult && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Request
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function AlertCircleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      fill="none"
      stroke="currentColor"
      viewBox="0 0 24 24"
      strokeWidth={2}
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}
