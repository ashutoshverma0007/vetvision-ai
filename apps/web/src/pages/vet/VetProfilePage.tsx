import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { Alert, AlertTitle, AlertDescription } from '../../components/ui/Alert';
import {
  Stethoscope,
  ShieldCheck,
  Clock,
  Building,
  Award,
  MapPin,
  Navigation,
  CheckCircle2,
  Save,
  Loader2
} from 'lucide-react';

export function VetProfilePage() {
  const { user, refreshUser } = useAuth();
  const profile = user?.veterinarianProfile;

  const [clinicName, setClinicName] = useState(profile?.clinicName || '');
  const [clinicAddress, setClinicAddress] = useState((profile as any)?.clinicAddress || '');
  const [specialization, setSpecialization] = useState(profile?.specialization || 'Large Animal & Bovine Dermatology');
  const [experienceYears, setExperienceYears] = useState(profile?.experienceYears || 0);
  const [latitude, setLatitude] = useState<string>((profile as any)?.latitude?.toString() || '30.2672');
  const [longitude, setLongitude] = useState<string>((profile as any)?.longitude?.toString() || '-97.7431');
  const [serviceRadiusKm, setServiceRadiusKm] = useState<string>((profile as any)?.serviceRadiusKm?.toString() || '50');
  const [isAvailable, setIsAvailable] = useState<boolean>((profile as any)?.isAvailable ?? true);
  const [acceptingConsultations, setAcceptingConsultations] = useState<boolean>((profile as any)?.acceptingConsultations ?? true);
  const [bio, setBio] = useState(profile?.bio || '');
  const [phone, setPhone] = useState(user?.phone || '');

  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleGetCurrentLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(pos.coords.latitude.toFixed(6));
        setLongitude(pos.coords.longitude.toFixed(6));
        setIsLocating(false);
      },
      (err) => {
        setIsLocating(false);
        alert(`Location acquisition failed: ${err.message}`);
      }
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);

    try {
      await api.veterinarians.updateProfile({
        clinicName: clinicName || null,
        clinicAddress: clinicAddress || null,
        specialization,
        experienceYears: Number(experienceYears),
        latitude: latitude ? parseFloat(latitude) : null,
        longitude: longitude ? parseFloat(longitude) : null,
        serviceRadiusKm: serviceRadiusKm ? parseFloat(serviceRadiusKm) : 50,
        isAvailable,
        acceptingConsultations,
        bio: bio || null,
        phone: phone || null
      });

      setSuccessMsg('Veterinary profile, availability, and geographic parameters updated successfully!');
      if (refreshUser) {
        await refreshUser();
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update veterinarian profile');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="container max-w-4xl py-8 space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Veterinarian Professional Profile
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Manage clinical credentials, geographic coordinates, availability, and consultation intake status
        </p>
      </div>

      {successMsg && (
        <Alert variant="success" className="border-emerald-500/30 bg-emerald-50/50 dark:bg-emerald-950/20">
          <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          <AlertTitle className="text-xs font-bold text-emerald-900 dark:text-emerald-200">Changes Saved</AlertTitle>
          <AlertDescription className="text-xs text-emerald-800 dark:text-emerald-300">{successMsg}</AlertDescription>
        </Alert>
      )}

      {errorMsg && (
        <Alert variant="destructive">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>{errorMsg}</AlertDescription>
        </Alert>
      )}

      <div className="grid md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center justify-between">
                <span>Practitioner Information & Location</span>
                {profile?.verificationStatus === 'VERIFIED' ? (
                  <Badge variant="success" className="gap-1">
                    <ShieldCheck className="h-3 w-3" /> Board Verified
                  </Badge>
                ) : (
                  <Badge variant="warning" className="gap-1">
                    <Clock className="h-3 w-3" /> Verification Pending
                  </Badge>
                )}
              </CardTitle>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSave} className="space-y-4 text-sm">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      disabled
                      value={`Dr. ${user?.firstName} ${user?.lastName}`}
                      className="w-full h-9 px-3 rounded-lg border border-input bg-muted text-xs cursor-not-allowed"
                    />
                  </div>
                  <div>
                    <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                      Board License #
                    </label>
                    <input
                      type="text"
                      disabled
                      value={profile?.licenseNumber || 'N/A'}
                      className="w-full h-9 px-3 rounded-lg border border-input bg-muted font-mono text-xs cursor-not-allowed"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                      Practice / Clinic Name
                    </label>
                    <Input
                      value={clinicName}
                      onChange={(e) => setClinicName(e.target.value)}
                      placeholder="e.g. Lone Star Veterinary Medical Center"
                    />
                  </div>
                  <div>
                    <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                      Direct Contact Phone
                    </label>
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 (555) 0199"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                    Clinic Physical Address
                  </label>
                  <Input
                    value={clinicAddress}
                    onChange={(e) => setClinicAddress(e.target.value)}
                    placeholder="e.g. 1200 Lone Star Pkwy, Austin, TX 78701"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                      Clinical Specialization
                    </label>
                    <Input
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      placeholder="e.g. Large Animal & Bovine Dermatology"
                    />
                  </div>
                  <div>
                    <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                      Years of Experience
                    </label>
                    <Input
                      type="number"
                      min="0"
                      max="70"
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(Number(e.target.value))}
                    />
                  </div>
                </div>

                {/* Geographic Matching Settings */}
                <div className="pt-3 border-t border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs uppercase font-bold text-foreground flex items-center gap-1.5">
                      <MapPin className="h-4 w-4 text-emerald-600" /> Geographic Coordinates (Geospatial Matching)
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleGetCurrentLocation}
                      disabled={isLocating}
                      className="text-xs gap-1 h-7"
                    >
                      {isLocating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Navigation className="h-3 w-3" />}
                      Use GPS
                    </Button>
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">Latitude</label>
                      <Input
                        value={latitude}
                        onChange={(e) => setLatitude(e.target.value)}
                        placeholder="30.2672"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">Longitude</label>
                      <Input
                        value={longitude}
                        onChange={(e) => setLongitude(e.target.value)}
                        placeholder="-97.7431"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-muted-foreground block mb-1">Service Radius (km)</label>
                      <Input
                        type="number"
                        min="1"
                        max="500"
                        value={serviceRadiusKm}
                        onChange={(e) => setServiceRadiusKm(e.target.value)}
                        placeholder="50"
                      />
                    </div>
                  </div>
                </div>

                {/* Availability & Intake Controls */}
                <div className="pt-3 border-t border-border space-y-2">
                  <span className="text-xs uppercase font-bold text-foreground block">
                    Consultation Acceptance & Status
                  </span>

                  <div className="grid sm:grid-cols-2 gap-3">
                    <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border cursor-pointer bg-card hover:bg-muted/30">
                      <input
                        type="checkbox"
                        checked={isAvailable}
                        onChange={(e) => setIsAvailable(e.target.checked)}
                        className="rounded border-input text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                      />
                      <div>
                        <span className="text-xs font-bold block text-foreground">Marked Available</span>
                        <span className="text-[11px] text-muted-foreground">Visible on active discover radar</span>
                      </div>
                    </label>

                    <label className="flex items-center gap-2 p-2.5 rounded-lg border border-border cursor-pointer bg-card hover:bg-muted/30">
                      <input
                        type="checkbox"
                        checked={acceptingConsultations}
                        onChange={(e) => setAcceptingConsultations(e.target.checked)}
                        className="rounded border-input text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                      />
                      <div>
                        <span className="text-xs font-bold block text-foreground">Accepting New Cases</span>
                        <span className="text-[11px] text-muted-foreground">Allow owners to submit consultation requests</span>
                      </div>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="text-xs uppercase font-bold text-muted-foreground block mb-1">
                    Professional Biography
                  </label>
                  <textarea
                    rows={3}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Board-certified veterinary practitioner specializing in cattle epidemiology..."
                    className="w-full p-2.5 rounded-lg border border-input bg-card text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button
                    type="submit"
                    disabled={isSaving}
                    className="gap-2 bg-emerald-600 hover:bg-emerald-700 font-semibold text-xs"
                  >
                    {isSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Profile & Geospatial Settings
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Info */}
        <div className="space-y-4">
          <Card className="border border-border">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                <Award className="h-4 w-4 text-emerald-600" /> Geospatial Matching Engine
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-2 leading-relaxed">
              <p>
                When an animal owner searches for veterinary care or submits an AI scan, VetVision AI calculates real-time Haversine proximity between their herd and your practice coordinates.
              </p>
              <p>
                Maintaining accurate coordinates and active consultation status ensures urgent cases within your {serviceRadiusKm || 50} km service radius are routed directly to your clinical queue.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
