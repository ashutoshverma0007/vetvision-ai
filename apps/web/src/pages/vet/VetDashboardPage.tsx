import React, { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import {
  Consultation,
  ConsultationStatus,
  ScreeningPriority,
  VetVerificationStatus,
  PredictedClass
} from '@vetvision/shared-types';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input } from '../../components/ui/Input';
import { Alert, AlertTitle, AlertDescription } from '../../components/ui/Alert';
import {
  Stethoscope,
  ShieldCheck,
  Clock,
  MessageSquareText,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  FileText,
  Download,
  Calendar,
  XCircle,
  Camera,
  MapPin,
  Search,
  Filter,
  Flame,
  AlertOctagon,
  Activity,
  User,
  Phone,
  Mail,
  Navigation
} from 'lucide-react';
import { formatDate, formatDateTime, calculateHaversineDistanceKm } from '../../lib/utils';

export function VetDashboardPage() {
  const { user } = useAuth();
  const [consultations, setConsultations] = useState<Consultation[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filters
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | ScreeningPriority>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | ConsultationStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState<'ALL' | 'TODAY' | 'WEEK'>('ALL');

  // Modal actions
  const [declineModalOpen, setDeclineModalOpen] = useState(false);
  const [declineTargetId, setDeclineTargetId] = useState<string | null>(null);
  const [declineReason, setDeclineReason] = useState('');

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleTargetId, setScheduleTargetId] = useState<string | null>(null);
  const [scheduledAtInput, setScheduledAtInput] = useState('');

  const [isActionLoading, setIsActionLoading] = useState(false);

  const loadData = async () => {
    try {
      const res = await api.consultations.list();
      setConsultations(res.consultations);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAcceptConsultation = async (consultationId: string) => {
    setIsActionLoading(true);
    try {
      await api.consultations.updateStatus(consultationId, ConsultationStatus.ACCEPTED);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to accept consultation');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleDeclineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!declineTargetId) return;
    setIsActionLoading(true);
    try {
      await api.consultations.updateStatus(declineTargetId, ConsultationStatus.CANCELLED, {
        declineReason: declineReason.trim() || 'Consultation declined by veterinarian'
      });
      setDeclineModalOpen(false);
      setDeclineTargetId(null);
      setDeclineReason('');
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to decline consultation');
    } finally {
      setIsActionLoading(false);
    }
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleTargetId || !scheduledAtInput) return;
    setIsActionLoading(true);
    try {
      await api.consultations.updateStatus(scheduleTargetId, ConsultationStatus.SCHEDULED, {
        scheduledAt: new Date(scheduledAtInput)
      });
      setScheduleModalOpen(false);
      setScheduleTargetId(null);
      setScheduledAtInput('');
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to schedule consultation');
    } finally {
      setIsActionLoading(false);
    }
  };

  const isVerified = user?.veterinarianProfile?.verificationStatus === VetVerificationStatus.VERIFIED;
  const vetLat = user?.veterinarianProfile?.latitude ?? null;
  const vetLng = user?.veterinarianProfile?.longitude ?? null;

  // Priority count aggregations
  const counts = useMemo(() => {
    const urgent = consultations.filter((c) => c.priority === ScreeningPriority.URGENT_REVIEW).length;
    const high = consultations.filter((c) => c.priority === ScreeningPriority.HIGH).length;
    const moderate = consultations.filter((c) => c.priority === ScreeningPriority.MODERATE).length;
    const routine = consultations.filter((c) => c.priority === ScreeningPriority.ROUTINE).length;
    const pendingIntake = consultations.filter(
      (c) => c.status === ConsultationStatus.REQUESTED && !c.veterinarianId
    ).length;
    return { urgent, high, moderate, routine, pendingIntake };
  }, [consultations]);

  // Priority-based sorting order: URGENT_REVIEW (0) > HIGH (1) > MODERATE (2) > ROUTINE (3)
  const priorityRank: Record<ScreeningPriority, number> = {
    [ScreeningPriority.URGENT_REVIEW]: 0,
    [ScreeningPriority.HIGH]: 1,
    [ScreeningPriority.MODERATE]: 2,
    [ScreeningPriority.ROUTINE]: 3
  };

  // Filtered & sorted consultation queue
  const filteredConsultations = useMemo(() => {
    return consultations
      .filter((c) => {
        // Priority filter
        if (priorityFilter !== 'ALL' && c.priority !== priorityFilter) return false;

        // Status filter
        if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;

        // Date filter
        if (dateFilter === 'TODAY') {
          const today = new Date().toDateString();
          if (new Date(c.createdAt).toDateString() !== today) return false;
        } else if (dateFilter === 'WEEK') {
          const sevenDaysAgo = new Date();
          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
          if (new Date(c.createdAt) < sevenDaysAgo) return false;
        }

        // Search query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase();
          const matchesAnimal = c.animal?.name.toLowerCase().includes(q) || c.animal?.species.toLowerCase().includes(q);
          const matchesOwner =
            c.owner?.firstName.toLowerCase().includes(q) || c.owner?.lastName.toLowerCase().includes(q);
          const matchesSubject = c.subject.toLowerCase().includes(q);
          if (!matchesAnimal && !matchesOwner && !matchesSubject) return false;
        }

        return true;
      })
      .sort((a, b) => {
        // First sort by Priority: URGENT_REVIEW first
        const pA = priorityRank[a.priority || ScreeningPriority.ROUTINE];
        const pB = priorityRank[b.priority || ScreeningPriority.ROUTINE];
        if (pA !== pB) return pA - pB;

        // Then sort by creation date descending
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [consultations, priorityFilter, statusFilter, dateFilter, searchQuery]);

  if (isLoading) {
    return (
      <div className="container py-20 flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  return (
    <div className="container max-w-6xl py-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Dr. {user?.firstName} {user?.lastName}
            </h1>
            {isVerified ? (
              <Badge variant="success" className="gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Board Verified
              </Badge>
            ) : (
              <Badge variant="warning" className="gap-1">
                <Clock className="h-3.5 w-3.5" /> Verification Pending
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-0.5">
            Clinical Practice Portal &bull; {user?.veterinarianProfile?.specialization || 'General Veterinary Medicine'} &bull; Clinic:{' '}
            <span className="font-semibold text-foreground">
              {user?.veterinarianProfile?.clinicName || 'VetVision Partner Clinic'}
            </span>
            {user?.veterinarianProfile?.clinicAddress && (
              <span> &bull; {user.veterinarianProfile.clinicAddress}</span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link to="/vet/profile">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <Stethoscope className="h-4 w-4 text-blue-600" /> Edit Clinic & GPS
            </Button>
          </Link>
          <Link to="/vet/consultations">
            <Button variant="outline" size="sm" className="gap-1.5 text-xs">
              <MessageSquareText className="h-4 w-4 text-emerald-600" /> Full Triage List
            </Button>
          </Link>
        </div>
      </div>

      {!isVerified && (
        <Alert variant="warning">
          <AlertTitle className="text-xs font-bold uppercase">Credentialing Review in Progress</AlertTitle>
          <AlertDescription className="text-xs">
            Your veterinary board license number ({user?.veterinarianProfile?.licenseNumber}) is currently queued for
            administrative verification. You can review and preview assigned patient cases in the interim.
          </AlertDescription>
        </Alert>
      )}

      {/* Priority Triage Aggregation Cards */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Flame className="h-4 w-4 text-red-500" /> Priority Triage Assessment Queue
          </h2>
          <span className="text-xs text-muted-foreground">Click a category card below to filter queue</span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {/* Urgent Review */}
          <button
            onClick={() => setPriorityFilter(priorityFilter === ScreeningPriority.URGENT_REVIEW ? 'ALL' : ScreeningPriority.URGENT_REVIEW)}
            className={`p-4 rounded-xl border text-left transition-all ${
              priorityFilter === ScreeningPriority.URGENT_REVIEW
                ? 'border-red-500 bg-red-50 dark:bg-red-950/40 ring-2 ring-red-500'
                : 'border-red-500/30 bg-red-50/30 dark:bg-red-950/10 hover:border-red-500/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1">
                <AlertOctagon className="h-3.5 w-3.5 animate-pulse" /> Urgent Review
              </span>
              <span className="h-2 w-2 rounded-full bg-red-600 animate-ping" />
            </div>
            <p className="text-3xl font-black text-red-600 dark:text-red-400 mt-2">{counts.urgent}</p>
            <p className="text-[11px] text-red-700/80 dark:text-red-300/80 mt-1">Critical signs / systemic distress</p>
          </button>

          {/* High Priority */}
          <button
            onClick={() => setPriorityFilter(priorityFilter === ScreeningPriority.HIGH ? 'ALL' : ScreeningPriority.HIGH)}
            className={`p-4 rounded-xl border text-left transition-all ${
              priorityFilter === ScreeningPriority.HIGH
                ? 'border-orange-500 bg-orange-50 dark:bg-orange-950/40 ring-2 ring-orange-500'
                : 'border-orange-500/30 bg-orange-50/30 dark:bg-orange-950/10 hover:border-orange-500/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-orange-600 dark:text-orange-400 flex items-center gap-1">
                <AlertTriangle className="h-3.5 w-3.5" /> High Priority
              </span>
            </div>
            <p className="text-3xl font-black text-orange-600 dark:text-orange-400 mt-2">{counts.high}</p>
            <p className="text-[11px] text-orange-700/80 dark:text-orange-300/80 mt-1">Severe lesion / rapid onset</p>
          </button>

          {/* Moderate Priority */}
          <button
            onClick={() => setPriorityFilter(priorityFilter === ScreeningPriority.MODERATE ? 'ALL' : ScreeningPriority.MODERATE)}
            className={`p-4 rounded-xl border text-left transition-all ${
              priorityFilter === ScreeningPriority.MODERATE
                ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 ring-2 ring-amber-500'
                : 'border-amber-500/30 bg-amber-50/30 dark:bg-amber-950/10 hover:border-amber-500/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400 flex items-center gap-1">
                <Activity className="h-3.5 w-3.5" /> Moderate
              </span>
            </div>
            <p className="text-3xl font-black text-amber-600 dark:text-amber-400 mt-2">{counts.moderate}</p>
            <p className="text-[11px] text-amber-700/80 dark:text-amber-300/80 mt-1">Mild lesions / progressive issue</p>
          </button>

          {/* Routine */}
          <button
            onClick={() => setPriorityFilter(priorityFilter === ScreeningPriority.ROUTINE ? 'ALL' : ScreeningPriority.ROUTINE)}
            className={`p-4 rounded-xl border text-left transition-all ${
              priorityFilter === ScreeningPriority.ROUTINE
                ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 ring-2 ring-emerald-500'
                : 'border-emerald-500/30 bg-emerald-50/30 dark:bg-emerald-950/10 hover:border-emerald-500/60'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Routine
              </span>
            </div>
            <p className="text-3xl font-black text-emerald-600 dark:text-emerald-400 mt-2">{counts.routine}</p>
            <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-1">Normal scan / routine checkup</p>
          </button>
        </div>
      </div>

      {/* Filter and Search Controls */}
      <Card className="border border-border">
        <CardContent className="pt-4 pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search patient name, species, owner name, or case subject..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-blue-600"
              />
            </div>

            {/* Dropdown Filters */}
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="ALL">All Statuses</option>
                <option value={ConsultationStatus.REQUESTED}>Requested (Intake)</option>
                <option value={ConsultationStatus.ACCEPTED}>Accepted</option>
                <option value={ConsultationStatus.SCHEDULED}>Scheduled</option>
                <option value={ConsultationStatus.IN_PROGRESS}>In Progress</option>
                <option value={ConsultationStatus.COMPLETED}>Completed</option>
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as any)}
                className="px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-600"
              >
                <option value="ALL">All Dates</option>
                <option value="TODAY">Submitted Today</option>
                <option value="WEEK">Last 7 Days</option>
              </select>

              {(priorityFilter !== 'ALL' || statusFilter !== 'ALL' || dateFilter !== 'ALL' || searchQuery) && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-xs text-muted-foreground hover:text-foreground h-8"
                  onClick={() => {
                    setPriorityFilter('ALL');
                    setStatusFilter('ALL');
                    setDateFilter('ALL');
                    setSearchQuery('');
                  }}
                >
                  Reset Filters
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Priority Consultation Queue */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <span>Consultation Case Queue</span>
            <Badge variant="outline" className="text-xs font-semibold">
              {filteredConsultations.length} {filteredConsultations.length === 1 ? 'case' : 'cases'}
            </Badge>
          </h2>

          <p className="text-xs text-muted-foreground">
            Ranked by <strong className="text-foreground">Clinical Screening Priority</strong> (Urgent &rarr; Routine)
          </p>
        </div>

        {filteredConsultations.length === 0 ? (
          <div className="text-center py-16 border border-dashed rounded-2xl bg-card space-y-2">
            <Stethoscope className="h-8 w-8 text-muted-foreground/30 mx-auto" />
            <p className="text-sm font-medium text-foreground">No consultations match the selected filters</p>
            <p className="text-xs text-muted-foreground">Try clearing filters or search keywords above.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredConsultations.map((con) => {
              const priority = con.priority || ScreeningPriority.ROUTINE;
              const scan = con.scan;
              const prediction = scan?.prediction;
              const report = scan?.screeningReport;

              // Symptoms formatting
              const rawSymptoms = report?.ownerSymptoms || (scan?.ownerSymptoms as any);
              const symptomsList: string[] = Array.isArray(rawSymptoms?.symptoms)
                ? rawSymptoms.symptoms
                : [];
              const symptomNotes: string = rawSymptoms?.symptomNotes || '';
              const durationDays: number | null = rawSymptoms?.durationDays ?? null;

              // Proximity distance calculation
              let distanceKm: number | null = null;
              if (vetLat && vetLng && (scan as any)?.latitude && (scan as any)?.longitude) {
                distanceKm = calculateHaversineDistanceKm(
                  vetLat,
                  vetLng,
                  (scan as any).latitude,
                  (scan as any).longitude
                );
              }

              return (
                <Card
                  key={con.id}
                  className={`border transition-all ${
                    priority === ScreeningPriority.URGENT_REVIEW
                      ? 'border-red-500/60 shadow-sm shadow-red-500/5 hover:border-red-500'
                      : priority === ScreeningPriority.HIGH
                        ? 'border-orange-500/50 hover:border-orange-500'
                        : priority === ScreeningPriority.MODERATE
                          ? 'border-amber-500/40 hover:border-amber-500'
                          : 'border-border hover:border-emerald-500/40'
                  }`}
                >
                  <CardContent className="pt-5 pb-5 space-y-4">
                    {/* Top Row: Priority & Status Badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Screening Priority Badge */}
                        {priority === ScreeningPriority.URGENT_REVIEW && (
                          <Badge variant="destructive" className="bg-red-600 text-white font-black text-xs gap-1.5 animate-pulse">
                            <AlertOctagon className="h-3.5 w-3.5" /> URGENT REVIEW REQUIRED
                          </Badge>
                        )}
                        {priority === ScreeningPriority.HIGH && (
                          <Badge variant="destructive" className="bg-orange-600 text-white font-bold text-xs gap-1.5">
                            <AlertTriangle className="h-3.5 w-3.5" /> HIGH PRIORITY
                          </Badge>
                        )}
                        {priority === ScreeningPriority.MODERATE && (
                          <Badge variant="warning" className="bg-amber-500 text-white font-bold text-xs gap-1.5">
                            <Activity className="h-3.5 w-3.5" /> MODERATE PRIORITY
                          </Badge>
                        )}
                        {priority === ScreeningPriority.ROUTINE && (
                          <Badge variant="outline" className="border-emerald-600 text-emerald-700 dark:text-emerald-300 font-semibold text-xs gap-1.5">
                            <CheckCircle2 className="h-3.5 w-3.5" /> ROUTINE
                          </Badge>
                        )}

                        {/* Consultation Status Badge */}
                        <Badge
                          variant={
                            con.status === ConsultationStatus.COMPLETED
                              ? 'success'
                              : con.status === ConsultationStatus.IN_PROGRESS
                                ? 'warning'
                                : con.status === ConsultationStatus.SCHEDULED
                                  ? 'default'
                                  : con.status === ConsultationStatus.CANCELLED
                                    ? 'destructive'
                                    : 'outline'
                          }
                          className="text-[11px] font-bold"
                        >
                          {con.status}
                        </Badge>

                        {/* Scheduled Time Banner if applicable */}
                        {con.scheduledAt && (
                          <span className="text-xs font-semibold text-blue-600 flex items-center gap-1 bg-blue-50 dark:bg-blue-950/40 px-2 py-0.5 rounded">
                            <Calendar className="h-3.5 w-3.5" /> Scheduled: {formatDateTime(con.scheduledAt)}
                          </span>
                        )}
                      </div>

                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> Intake: {formatDate(con.createdAt)}
                      </span>
                    </div>

                    {/* Middle Section: Patient Details, AI Result, Location */}
                    <div className="grid md:grid-cols-3 gap-4">
                      {/* Column 1: Patient & Owner Information */}
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          Patient & Owner Details
                        </span>
                        <h4 className="font-bold text-base text-foreground flex items-center gap-2">
                          {con.animal?.name}
                          <span className="text-xs font-normal text-muted-foreground">
                            ({con.animal?.species} &bull; {con.animal?.breed || 'Unknown breed'})
                          </span>
                        </h4>

                        <div className="text-xs text-muted-foreground space-y-0.5 pt-1">
                          <p className="flex items-center gap-1.5 text-foreground font-medium">
                            <User className="h-3.5 w-3.5 text-muted-foreground" />
                            {con.owner?.firstName} {con.owner?.lastName}
                          </p>
                          {con.owner?.phone && (
                            <p className="flex items-center gap-1.5">
                              <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                              {con.owner.phone}
                            </p>
                          )}
                          {con.owner?.email && (
                            <p className="flex items-center gap-1.5">
                              <Mail className="h-3.5 w-3.5 text-muted-foreground" />
                              {con.owner.email}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Column 2: AI Screening Classification & Date */}
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                          AI Screening Observation
                        </span>

                        {scan ? (
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              {prediction?.predictedClass === PredictedClass.NORMAL && (
                                <Badge variant="success" className="text-xs font-bold">NORMAL CLASSIFICATION</Badge>
                              )}
                              {prediction?.predictedClass === PredictedClass.MILD && (
                                <Badge variant="warning" className="text-xs font-bold">MILD LESIONS DETECTED</Badge>
                              )}
                              {prediction?.predictedClass === PredictedClass.SEVERE && (
                                <Badge variant="destructive" className="text-xs font-bold">SEVERE CUTANEOUS LESIONS</Badge>
                              )}
                              {(!prediction || prediction.status === 'MODEL_UNAVAILABLE') && (
                                <Badge variant="info" className="text-xs">SCREENING OFFLINE</Badge>
                              )}

                              {prediction?.confidence && (
                                <span className="text-xs font-semibold text-muted-foreground">
                                  {(prediction.confidence * 100).toFixed(1)}% conf.
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-muted-foreground flex items-center gap-1 pt-0.5">
                              <Camera className="h-3.5 w-3.5 text-blue-600" /> Scan captured: {formatDate(scan.captureTimestamp)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Body Part: <strong>{scan.bodyPart || 'Cutaneous tissue'}</strong>
                            </p>
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">No image scan linked to this consultation.</p>
                        )}

                        {/* Location / Proximity */}
                        <div className="pt-1 text-xs text-muted-foreground flex items-center gap-1.5">
                          <Navigation className="h-3.5 w-3.5 text-emerald-600" />
                          {distanceKm !== null ? (
                            <span>Geographic distance: <strong>{distanceKm} km away</strong></span>
                          ) : (
                            <span>Location: <strong>Local catchment area</strong> (&le; 50 km)</span>
                          )}
                        </div>
                      </div>

                      {/* Column 3: Owner-Reported Symptoms & Urgency Rationale */}
                      <div className="space-y-1.5 bg-muted/20 p-3 rounded-xl border border-border/60">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                          Reported Signs & Clinical Rationale
                        </span>

                        {symptomsList.length > 0 ? (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {symptomsList.map((symp) => (
                              <Badge
                                key={symp}
                                variant={
                                  symp.includes('inability') || symp.includes('severe') || symp.includes('deteriorat')
                                    ? 'destructive'
                                    : 'outline'
                                }
                                className="text-[10px] capitalize"
                              >
                                {symp.replace(/_/g, ' ')}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground line-clamp-2">
                            {con.description || 'No systemic warning signs reported by owner.'}
                          </p>
                        )}

                        {durationDays && (
                          <p className="text-[11px] text-muted-foreground pt-0.5">
                            Duration: <strong>{durationDays} days</strong>
                          </p>
                        )}

                        {report?.priorityReasons && report.priorityReasons.length > 0 && (
                          <p className="text-[11px] text-foreground font-medium line-clamp-2 pt-0.5">
                            &bull; {report.priorityReasons[0]}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Bottom Action Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border/60">
                      {/* Left: Report Inspection Actions */}
                      <div className="flex flex-wrap items-center gap-2">
                        {scan && (
                          <>
                            <Link to={`/scans/${scan.id}/report`}>
                              <Button size="sm" variant="outline" className="text-xs gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                                <FileText className="h-3.5 w-3.5 text-emerald-600" /> View Health Screening Report
                              </Button>
                            </Link>

                            <a
                              href={`/api/v1/scans/${scan.id}/report/pdf`}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              <Button size="sm" variant="ghost" className="text-xs gap-1.5 text-muted-foreground hover:text-foreground">
                                <Download className="h-3.5 w-3.5" /> PDF
                              </Button>
                            </a>
                          </>
                        )}

                        <Link to={`/consultations/${con.id}`}>
                          <Button size="sm" variant="ghost" className="text-xs text-muted-foreground hover:text-foreground">
                            View Case Record
                          </Button>
                        </Link>
                      </div>

                      {/* Right: Veterinary Workflow State Transitions */}
                      <div className="flex flex-wrap items-center gap-2">
                        {con.status === ConsultationStatus.REQUESTED && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs text-red-600 hover:bg-red-50 hover:text-red-700"
                              onClick={() => {
                                setDeclineTargetId(con.id);
                                setDeclineModalOpen(true);
                              }}
                            >
                              <XCircle className="h-3.5 w-3.5 mr-1" /> Decline
                            </Button>

                            <Button
                              size="sm"
                              variant="primary"
                              className="text-xs bg-emerald-600 hover:bg-emerald-700 gap-1.5"
                              onClick={() => handleAcceptConsultation(con.id)}
                              isLoading={isActionLoading}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" /> Accept Case
                            </Button>
                          </>
                        )}

                        {(con.status === ConsultationStatus.ACCEPTED || con.status === ConsultationStatus.SCHEDULED) && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs gap-1.5"
                              onClick={() => {
                                setScheduleTargetId(con.id);
                                setScheduleModalOpen(true);
                              }}
                            >
                              <Calendar className="h-3.5 w-3.5 text-blue-600" />
                              {con.scheduledAt ? 'Reschedule' : 'Schedule Visit'}
                            </Button>

                            <Link to={`/consultations/${con.id}`}>
                              <Button size="sm" className="text-xs bg-blue-600 hover:bg-blue-700 gap-1.5">
                                Clinical Workspace <ArrowRight className="h-3.5 w-3.5" />
                              </Button>
                            </Link>
                          </>
                        )}

                        {con.status === ConsultationStatus.IN_PROGRESS && (
                          <Link to={`/consultations/${con.id}`}>
                            <Button size="sm" className="text-xs bg-amber-600 hover:bg-amber-700 gap-1.5">
                              <Stethoscope className="h-3.5 w-3.5" /> Author Notes & Complete
                            </Button>
                          </Link>
                        )}

                        {con.status === ConsultationStatus.COMPLETED && (
                          <Link to={`/consultations/${con.id}`}>
                            <Button size="sm" variant="outline" className="text-xs gap-1.5 text-emerald-600">
                              <CheckCircle2 className="h-3.5 w-3.5" /> View Completed File
                            </Button>
                          </Link>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Decline Consultation Modal */}
      <Modal
        isOpen={declineModalOpen}
        onClose={() => {
          setDeclineModalOpen(false);
          setDeclineTargetId(null);
          setDeclineReason('');
        }}
        title="Decline Consultation Request"
        description="Provide a transparent clinical or scheduling reason for declining this request."
      >
        <form onSubmit={handleDeclineSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Reason for Declining <span className="text-red-500">*</span>
            </label>
            <textarea
              required
              rows={3}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              placeholder="e.g. Beyond clinic catchment area / Specialized surgical facility required / Out of office"
              className="w-full p-2.5 rounded-lg border border-border bg-background text-xs focus:outline-none focus:ring-1 focus:ring-red-600"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setDeclineModalOpen(false);
                setDeclineTargetId(null);
              }}
            >
              Back
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="destructive"
              className="bg-red-600 hover:bg-red-700 text-xs"
              isLoading={isActionLoading}
            >
              Confirm Decline
            </Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Visit Modal */}
      <Modal
        isOpen={scheduleModalOpen}
        onClose={() => {
          setScheduleModalOpen(false);
          setScheduleTargetId(null);
          setScheduledAtInput('');
        }}
        title="Schedule Veterinary Appointment"
        description="Select date and time for in-person clinic visit or tele-veterinary evaluation."
      >
        <form onSubmit={handleScheduleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Appointment Date & Time <span className="text-red-500">*</span>
            </label>
            <Input
              type="datetime-local"
              required
              value={scheduledAtInput}
              onChange={(e) => setScheduledAtInput(e.target.value)}
              className="text-xs"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setScheduleModalOpen(false);
                setScheduleTargetId(null);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              variant="primary"
              className="bg-blue-600 hover:bg-blue-700 text-xs"
              isLoading={isActionLoading}
            >
              Confirm Appointment
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
export default VetDashboardPage;
