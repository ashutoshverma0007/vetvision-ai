import { PredictedClass, PredictionStatus, ScreeningPriority } from '@vetvision/shared-types';

export interface OwnerSymptomsData {
  symptoms?: string[];
  symptomNotes?: string;
  durationDays?: number;
}

export interface PriorityAssessmentInput {
  predictedClass?: PredictedClass | null;
  predictionStatus: PredictionStatus;
  confidence?: number | null;
  normalProbability?: number | null;
  mildProbability?: number | null;
  severeProbability?: number | null;
  ownerSymptoms?: OwnerSymptomsData | null;
  previousScansCount?: number;
  hasDeterioratedFromHistory?: boolean;
}

export interface PriorityAssessmentResult {
  priorityLevel: ScreeningPriority;
  priorityScore: number; // 0 to 100 scale for internal sorting
  reasons: string[];
  summary: string;
  recommendedAction: string;
  clinicalDisclaimer: string;
}

// Configurable symptom risk definitions
const CRITICAL_WARNING_SYMPTOMS = new Set([
  'inability_to_stand',
  'recumbency',
  'severe_weakness',
  'rapid_deterioration',
  'high_fever',
  'respiratory_distress',
  'unresponsive'
]);

const ELEVATED_WARNING_SYMPTOMS = new Set([
  'loss_of_appetite',
  'anorexia',
  'ulcerated_lesions',
  'extensive_nodules',
  'milk_drop',
  'discharge'
]);

export class PriorityAssessmentService {
  /**
   * Transparent, explainable rule-based triage assessment engine.
   * Evaluates AI visual screening probabilities combined with owner-reported systemic symptoms
   * and longitudinal historical progression.
   */
  public evaluate(input: PriorityAssessmentInput): PriorityAssessmentResult {
    const reasons: string[] = [];
    let score = 0;
    let hasCriticalSystemicSign = false;
    let hasElevatedSystemicSign = false;

    // -------------------------------------------------------------------------
    // Rule 1: AI Model Visual Classification Baseline
    // -------------------------------------------------------------------------
    if (input.predictionStatus === PredictionStatus.AVAILABLE && input.predictedClass) {
      switch (input.predictedClass) {
        case PredictedClass.SEVERE:
          score += 45;
          reasons.push(
            `AI image analysis classified cutaneous patterns as SEVERE with ${
              input.confidence ? (input.confidence * 100).toFixed(1) + '%' : 'high'
            } model confidence (+45 pts).`
          );
          break;
        case PredictedClass.MILD:
          score += 25;
          reasons.push(
            `AI image analysis classified cutaneous patterns as MILD localized eruptions with ${
              input.confidence ? (input.confidence * 100).toFixed(1) + '%' : 'moderate'
            } model confidence (+25 pts).`
          );
          break;
        case PredictedClass.NORMAL:
          score += 5;
          reasons.push(
            `AI image analysis detected NORMAL skin tissue without significant eruptive lesions (+5 pts).`
          );
          break;
      }

      // High probability of severe lesions adds nuance
      if ((input.severeProbability ?? 0) > 0.4 && input.predictedClass !== PredictedClass.SEVERE) {
        score += 15;
        reasons.push(
          `Sub-threshold severe probability elevated at ${((input.severeProbability ?? 0) * 100).toFixed(
            1
          )}%, warranting clinical vigilance (+15 pts).`
        );
      }
    } else if (
      input.predictionStatus === PredictionStatus.MODEL_UNAVAILABLE ||
      input.predictionStatus === PredictionStatus.LOW_CONFIDENCE
    ) {
      score += 20;
      reasons.push(
        `AI model evaluation is ${input.predictionStatus}; physical clinical evaluation required (+20 pts).`
      );
    }

    // -------------------------------------------------------------------------
    // Rule 2: Critical Owner-Reported Warning Symptoms (Systemic Flags)
    // -------------------------------------------------------------------------
    const normalizedSymptoms = (input.ownerSymptoms?.symptoms || []).map((s) =>
      s.toLowerCase().trim().replace(/[\s-]+/g, '_')
    );

    for (const sym of normalizedSymptoms) {
      if (CRITICAL_WARNING_SYMPTOMS.has(sym)) {
        hasCriticalSystemicSign = true;
        score += 40;
        const readable = sym.replace(/_/g, ' ');
        reasons.push(
          `CRITICAL WARNING FLAG: Owner reported systemic sign "${readable}" (+40 pts).`
        );
      } else if (ELEVATED_WARNING_SYMPTOMS.has(sym)) {
        hasElevatedSystemicSign = true;
        score += 20;
        const readable = sym.replace(/_/g, ' ');
        reasons.push(
          `Elevated systemic sign reported: "${readable}" (+20 pts).`
        );
      }
    }

    // Free text symptom notes scan for danger keywords
    if (input.ownerSymptoms?.symptomNotes) {
      const text = input.ownerSymptoms.symptomNotes.toLowerCase();
      if (text.includes('cannot stand') || text.includes('unable to stand') || text.includes('downer') || text.includes('recumbent')) {
        if (!hasCriticalSystemicSign) {
          hasCriticalSystemicSign = true;
          score += 40;
          reasons.push(
            'CRITICAL WARNING FLAG: Owner notes indicate animal is down / unable to stand (+40 pts).'
          );
        }
      }
      if (text.includes('not eating') || text.includes('refusing food') || text.includes('anorexia')) {
        if (!hasElevatedSystemicSign) {
          hasElevatedSystemicSign = true;
          score += 15;
          reasons.push('Owner notes indicate significant anorexia / cessation of feeding (+15 pts).');
        }
      }
      if (text.includes('rapid') || text.includes('spreading fast') || text.includes('worsened suddenly')) {
        score += 15;
        reasons.push('Owner notes acute rapid symptom onset / deterioration (+15 pts).');
      }
    }

    // -------------------------------------------------------------------------
    // Rule 3: Longitudinal Progression Check
    // -------------------------------------------------------------------------
    if (input.hasDeterioratedFromHistory) {
      score += 20;
      reasons.push(
        'Longitudinal history shows progression or lesion spread compared to prior scans (+20 pts).'
      );
    }

    // -------------------------------------------------------------------------
    // Rule 4: Critical Override Principle (AI Safety Guardrail)
    // "Do not allow a Normal prediction to override serious owner-reported warning symptoms"
    // -------------------------------------------------------------------------
    let finalPriority: ScreeningPriority;

    if (hasCriticalSystemicSign) {
      finalPriority = ScreeningPriority.URGENT_REVIEW;
      if (input.predictedClass === PredictedClass.NORMAL) {
        reasons.push(
          'SAFETY RULE TRIGGERED: Normal visual AI classification is superseded by critical systemic clinical signs.'
        );
      }
    } else if (score >= 60 || input.predictedClass === PredictedClass.SEVERE) {
      finalPriority = hasElevatedSystemicSign
        ? ScreeningPriority.URGENT_REVIEW
        : ScreeningPriority.HIGH;
    } else if (
      score >= 20 ||
      input.predictedClass === PredictedClass.MILD ||
      hasElevatedSystemicSign ||
      input.predictionStatus === PredictionStatus.MODEL_UNAVAILABLE ||
      input.predictionStatus === PredictionStatus.LOW_CONFIDENCE
    ) {
      finalPriority = ScreeningPriority.MODERATE;
    } else {
      finalPriority = ScreeningPriority.ROUTINE;
    }

    // Normalizing score to 0-100 range
    const cappedScore = Math.min(100, Math.max(0, score));

    // Summary & Recommended Actions
    let summary: string;
    let recommendedAction: string;

    switch (finalPriority) {
      case ScreeningPriority.URGENT_REVIEW:
        summary =
          'Urgent veterinary triage recommended. Patient exhibits systemic warning signs or acute cutaneous disease patterns requiring prompt in-person clinical assessment.';
        recommendedAction =
          'Contact a licensed veterinarian or emergency veterinary clinic immediately. Isolate animal from herd to prevent potential horizontal transmission, ensure clean hydration, and monitor core rectal temperature.';
        break;
      case ScreeningPriority.HIGH:
        summary =
          'High priority clinical screening. AI analysis detected pronounced cutaneous lesion patterns characteristic of advanced or severe viral eruption.';
        recommendedAction =
          'Schedule an urgent veterinary consultation within 24 hours. Initiate isolation protocols, photograph lesion margins for progression tracking, and withhold non-prescribed systemic therapies.';
        break;
      case ScreeningPriority.MODERATE:
        summary =
          'Moderate priority screening. Localized circumscribed nodules or owner-reported clinical indicators suggest mild eruptive or indeterminate condition.';
        recommendedAction =
          'Request a veterinary consultation within 48 to 72 hours. Monitor feeding, milk yield, and re-scan lesion sites every 3 days to identify any progression.';
        break;
      case ScreeningPriority.ROUTINE:
      default:
        summary =
          'Routine screening observation. AI evaluation indicates normal skin morphology without evident eruptive dermatological lesions, and no critical warning flags were reported.';
        recommendedAction =
          'Maintain regular prophylactic herd health management, keep vaccination records up to date, and perform repeat screening if unusual cutaneous swellings or behavioral changes emerge.';
        break;
    }

    const clinicalDisclaimer =
      'AI-ASSISTED SCREENING REPORT & TRIAGE NOTICE: This assessment is an automated triage decision-support tool generated from computer vision models and rule-based heuristics. It does NOT constitute a definitive veterinary medical diagnosis, prognosis, or prescription. Definitive diagnosis of bovine contagious dermatoses or lumpy skin disease requires hands-on clinical examination, histopathology, or confirmatory laboratory PCR testing by a licensed veterinary practitioner.';

    return {
      priorityLevel: finalPriority,
      priorityScore: cappedScore,
      reasons,
      summary,
      recommendedAction,
      clinicalDisclaimer
    };
  }
}

export const priorityAssessmentService = new PriorityAssessmentService();
