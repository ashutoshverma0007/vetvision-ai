import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import { ScreeningReport, ScreeningPriority, PredictedClass } from '@vetvision/shared-types';
import { Card, CardHeader, CardTitle, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Alert, AlertTitle, AlertDescription } from '../../components/ui/Alert';
import {
  FileText,
  Download,
  ArrowLeft,
  ShieldCheck,
  AlertTriangle,
  Stethoscope,
  Clock,
  Activity,
  History,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Loader2,
  Compass
} from 'lucide-react';
import { formatDateTime } from '../../lib/utils';

export function ScreeningReportPage() {
  const { id: scanId } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [report, setReport] = useState<ScreeningReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadReport() {
      if (!scanId) return;
      try {
        const res = await api.scans.getReport(scanId);
        setReport(res.report);
      } catch (err: any) {
        setError(err.message || 'Failed to retrieve screening report');
      } finally {
        setIsLoading(false);
      }
    }
    loadReport();
  }, [scanId]);

  const handleDownloadPdf = async () => {
    if (!scanId) return;
    setIsDownloadingPdf(true);
    try {
      await api.scans.downloadPdfReport(scanId, `VetVision-Report-${report?.reportNumber || scanId.slice(0, 8)}.pdf`);
    } catch (err: any) {
      alert(err.message || 'PDF download failed');
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  if (isLoading) {
    return (
      <div className="container py-24 flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-600" />
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="container py-16 max-w-md text-center space-y-4">
        <Alert variant="destructive">
          <AlertTitle>Report Not Found</AlertTitle>
          <AlertDescription>{error || 'Unable to generate screening report for this scan.'}</AlertDescription>
        </Alert>
        <Link to={`/scans/${scanId}`}>
          <Button variant="outline">&larr; Return to Scan</Button>
        </Link>
      </div>
    );
  }

  const scan = report.scan;
  const animal = report.animal || scan?.animal;
  const prediction = scan?.prediction;

  // Priority Styling Helpers
  const getPriorityStyle = (priority: ScreeningPriority) => {
    switch (priority) {
      case ScreeningPriority.URGENT_REVIEW:
        return {
          bg: 'bg-red-500/10 border-red-500/40 text-red-700 dark:text-red-300',
          badgeVariant: 'destructive' as const,
          label: 'URGENT REVIEW'
        };
      case ScreeningPriority.HIGH:
        return {
          bg: 'bg-orange-500/10 border-orange-500/40 text-orange-700 dark:text-orange-300',
          badgeVariant: 'warning' as const,
          label: 'HIGH PRIORITY'
        };
      case ScreeningPriority.MODERATE:
        return {
          bg: 'bg-amber-500/10 border-amber-500/40 text-amber-700 dark:text-amber-300',
          badgeVariant: 'warning' as const,
          label: 'MODERATE PRIORITY'
        };
      case ScreeningPriority.ROUTINE:
      default:
        return {
          bg: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-700 dark:text-emerald-300',
          badgeVariant: 'success' as const,
          label: 'ROUTINE EVALUATION'
        };
    }
  };

  const priorityMeta = getPriorityStyle(report.priorityLevel);

  return (
    <div className="container max-w-5xl py-8 space-y-6">
      {/* Top Navigation & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <Link
          to={`/scans/${scanId}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Scan Analysis
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            className="gap-2 border-border shadow-sm text-xs font-semibold"
          >
            {isDownloadingPdf ? <Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> : <Download className="h-4 w-4" />}
            {isDownloadingPdf ? 'Generating PDF...' : 'Download Official PDF Report'}
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() =>
              navigate(`/find-a-vet?animalId=${report.animalId}&scanId=${report.scanId}`)
            }
            className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold"
          >
            <Compass className="h-4 w-4" />
            Find Nearby Care
          </Button>
        </div>
      </div>

      {/* Official Document Banner */}
      <Card className="border border-border/80 shadow-sm overflow-hidden">
        {/* Document Header */}
        <div className="p-6 bg-gradient-to-r from-emerald-800 to-teal-900 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-bold uppercase tracking-widest text-emerald-300">
                VetVision AI Clinical Platform
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-950/60 text-emerald-200 border border-emerald-400/30">
                Official Document
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight">ANIMAL HEALTH SCREENING REPORT</h1>
            <p className="text-xs text-emerald-100/80 mt-0.5">
              Automated computer vision triage & clinical decision support
            </p>
          </div>

          <div className="text-left md:text-right text-xs text-emerald-100/90 font-mono space-y-1">
            <div>Report ID: <span className="font-bold text-white">{report.reportNumber}</span></div>
            <div>Generated: {formatDateTime(report.createdAt)}</div>
            <div>Model: EfficientNet-B0 (ONNX Production)</div>
          </div>
        </div>

        {/* Priority Triage Bar */}
        <div className={`p-4 border-b flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${priorityMeta.bg}`}>
          <div className="flex items-center gap-3">
            <Badge variant={priorityMeta.badgeVariant} className="text-xs font-black px-3 py-1 tracking-wider uppercase">
              {priorityMeta.label}
            </Badge>
            <div>
              <span className="font-bold text-sm block">Triage Priority Score: {report.priorityScore} / 100</span>
              <span className="text-xs opacity-90">Calculated via explainable rule heuristics & systemic signs</span>
            </div>
          </div>

          <div className="text-xs opacity-80 sm:text-right">
            Rule-based triage level &bull; Physical examination recommended
          </div>
        </div>

        <CardContent className="p-6 space-y-6">
          {/* Patient Demographics & Scan Information */}
          <div className="grid md:grid-cols-2 gap-4 p-4 rounded-xl bg-muted/30 border border-border">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-emerald-600" /> Patient Identification
              </h3>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <span className="text-muted-foreground">Animal Name:</span>
                <span className="font-bold text-foreground">{animal?.name || 'Unknown'}</span>

                <span className="text-muted-foreground">Species:</span>
                <span className="font-medium text-foreground">{animal?.species}</span>

                <span className="text-muted-foreground">Breed:</span>
                <span className="text-foreground">{animal?.breed || 'Not specified'}</span>

                <span className="text-muted-foreground">Sex / Weight:</span>
                <span className="text-foreground">
                  {animal?.sex} {animal?.weight ? `• ${animal.weight} kg` : ''}
                </span>

                <span className="text-muted-foreground">Identification #:</span>
                <span className="font-mono text-foreground">{animal?.identificationNumber || 'N/A'}</span>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-emerald-600" /> Scan Metadata
              </h3>
              <div className="grid grid-cols-2 gap-y-1.5 text-xs">
                <span className="text-muted-foreground">Anatomical Region:</span>
                <span className="font-medium text-foreground">{scan?.bodyPart || 'Lateral Body'}</span>

                <span className="text-muted-foreground">Capture Timestamp:</span>
                <span className="text-foreground">{scan ? formatDateTime(scan.captureTimestamp) : 'N/A'}</span>

                <span className="text-muted-foreground">Image Asset ID:</span>
                <span className="font-mono text-foreground">{scan?.fileAssetId?.slice(0, 12)}...</span>

                <span className="text-muted-foreground">Inference Latency:</span>
                <span className="text-foreground">{prediction?.inferenceTimeMs ? `${prediction.inferenceTimeMs} ms` : 'N/A'}</span>
              </div>
            </div>
          </div>

          {/* Diagnostic Photograph & AI Visual Probability Bars */}
          <div className="grid md:grid-cols-2 gap-6">
            {/* Photograph */}
            <div className="space-y-2">
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                Diagnostic Photograph
              </span>
              <div className="rounded-xl overflow-hidden border border-border bg-black/90 min-h-[260px] flex items-center justify-center p-2">
                {scan?.fileAssetId ? (
                  <img
                    src={`/api/v1/files/${scan.fileAssetId}`}
                    alt="Diagnostic Lesion Capture"
                    className="max-h-[300px] w-auto max-w-full rounded-lg object-contain shadow"
                  />
                ) : (
                  <div className="text-muted-foreground text-xs">No image asset available</div>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground text-center">
                High-resolution cutaneous evaluation capture &bull; SHA-256 Verified
              </p>
            </div>

            {/* AI Inference Verdict & Class Probabilities */}
            <div className="space-y-4">
              <div className="p-4 rounded-xl border border-border bg-card space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Model Classification
                  </span>
                  <Badge
                    variant={
                      prediction?.predictedClass === PredictedClass.NORMAL
                        ? 'success'
                        : prediction?.predictedClass === PredictedClass.MILD
                          ? 'warning'
                          : 'destructive'
                    }
                    className="text-xs font-bold uppercase"
                  >
                    {prediction?.predictedClass || 'REVIEW_REQUIRED'}
                  </Badge>
                </div>

                <div>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>Overall Confidence</span>
                    <span className="text-emerald-600">
                      {prediction?.confidence ? (prediction.confidence * 100).toFixed(1) : 0}%
                    </span>
                  </div>
                  <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                    <div
                      className="bg-emerald-600 h-2 rounded-full"
                      style={{ width: `${(prediction?.confidence || 0) * 100}%` }}
                    />
                  </div>
                </div>

                {/* 3-Class Probability Distribution */}
                <div className="space-y-2 pt-2 border-t border-border">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground block">
                    Three-Class Probability Breakdown
                  </span>

                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span>Normal (Non-eruptive)</span>
                      <span className="font-semibold text-foreground">
                        {prediction?.normalProbability ? (prediction.normalProbability * 100).toFixed(1) : 0}%
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-emerald-500 h-2 rounded-full"
                        style={{ width: `${(prediction?.normalProbability || 0) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span>Mild (Localized nodules)</span>
                      <span className="font-semibold text-foreground">
                        {prediction?.mildProbability ? (prediction.mildProbability * 100).toFixed(1) : 0}%
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-amber-500 h-2 rounded-full"
                        style={{ width: `${(prediction?.mildProbability || 0) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-xs text-muted-foreground mb-1">
                      <span>Severe (Diffuse necrosis)</span>
                      <span className="font-semibold text-foreground">
                        {prediction?.severeProbability ? (prediction.severeProbability * 100).toFixed(1) : 0}%
                      </span>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2 overflow-hidden">
                      <div
                        className="bg-red-500 h-2 rounded-full"
                        style={{ width: `${(prediction?.severeProbability || 0) * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Explainable Triage Reasons Box */}
              <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-2">
                <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <HelpCircle className="h-3.5 w-3.5 text-emerald-600" />
                  Explainable Priority Rationale
                </span>
                <ul className="space-y-1.5 text-xs text-foreground/90 pl-1">
                  {(report.priorityReasons as string[]).map((reason, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="text-emerald-600 font-bold">•</span>
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Owner-Reported Symptoms & Longitudinal History */}
          <div className="grid md:grid-cols-2 gap-4 p-4 rounded-xl bg-card border border-border">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block mb-1">
                Owner-Reported Symptoms & Context
              </span>
              {report.ownerSymptoms?.symptoms && report.ownerSymptoms.symptoms.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {report.ownerSymptoms.symptoms.map((s, idx) => (
                    <Badge key={idx} variant="outline" className="text-xs capitalize">
                      {s.replace(/_/g, ' ')}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No specific critical warning signs flagged by owner.</p>
              )}
              {report.ownerSymptoms?.symptomNotes && (
                <p className="text-xs text-foreground/90 italic bg-muted/40 p-2 rounded-lg border border-border mt-2">
                  "{report.ownerSymptoms.symptomNotes}"
                </p>
              )}
            </div>

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block mb-1 flex items-center gap-1">
                <History className="h-3.5 w-3.5 text-emerald-600" /> Longitudinal Trend Comparison
              </span>
              <p className="text-xs text-foreground font-semibold">
                {(report.historicalComparison as any)?.trend || 'Initial screening session'}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Previous Scans on Record: {(report.historicalComparison as any)?.previousScansCount || 0}
              </p>
            </div>
          </div>

          {/* Clinical Summary & Recommended Action */}
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/10 space-y-3">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block mb-1">
                Screening Summary
              </span>
              <p className="text-xs sm:text-sm text-foreground leading-relaxed">{report.summary}</p>
            </div>

            <div className="pt-2 border-t border-emerald-500/20">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 block mb-1">
                Recommended Next Action
              </span>
              <p className="text-xs sm:text-sm font-medium text-foreground leading-relaxed">
                {report.recommendedAction}
              </p>
            </div>
          </div>

          {/* Mandatory Clinical Limitations & Disclaimer */}
          <Alert variant="warning" className="border-amber-500/30 bg-amber-50/40 dark:bg-amber-950/20">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-xs font-bold uppercase text-amber-900 dark:text-amber-200">
              Regulatory & Clinical Disclaimer
            </AlertTitle>
            <AlertDescription className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed mt-1">
              {report.clinicalDisclaimer}
            </AlertDescription>
          </Alert>

          {/* Bottom CTA to Book Consultation */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-xl bg-muted/40 border border-border">
            <div>
              <h4 className="text-sm font-bold text-foreground">Schedule a Consultation for this Report</h4>
              <p className="text-xs text-muted-foreground">
                Connect directly with a registered veterinarian who can evaluate this report and provide official clinical notes.
              </p>
            </div>

            <Button
              onClick={() => navigate(`/find-a-vet?animalId=${report.animalId}&scanId=${report.scanId}`)}
              className="gap-2 bg-emerald-600 hover:bg-emerald-700 font-semibold text-xs whitespace-nowrap"
            >
              <Stethoscope className="h-4 w-4" />
              Find a Vet for this Report
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

