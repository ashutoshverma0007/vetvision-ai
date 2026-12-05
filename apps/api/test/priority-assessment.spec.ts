import { describe, it, expect } from 'vitest';
import { priorityAssessmentService } from '../src/services/priority-assessment.service.js';
import { PredictedClass, PredictionStatus, ScreeningPriority } from '@vetvision/shared-types';

describe('Priority Assessment Engine & AI Safety Guardrails', () => {
  it('1. Routine classification for normal image with no owner symptoms', () => {
    const result = priorityAssessmentService.evaluate({
      predictedClass: PredictedClass.NORMAL,
      predictionStatus: PredictionStatus.AVAILABLE,
      confidence: 0.95,
      normalProbability: 0.95,
      mildProbability: 0.03,
      severeProbability: 0.02,
      ownerSymptoms: null
    });

    expect(result.priorityLevel).toBe(ScreeningPriority.ROUTINE);
    expect(result.priorityScore).toBeLessThan(25);
    expect(result.reasons.some((r) => r.includes('NORMAL'))).toBe(true);
    expect(result.clinicalDisclaimer).toContain('AI-ASSISTED SCREENING REPORT');
  });

  it('2. Moderate priority for mild localized lesions', () => {
    const result = priorityAssessmentService.evaluate({
      predictedClass: PredictedClass.MILD,
      predictionStatus: PredictionStatus.AVAILABLE,
      confidence: 0.88,
      normalProbability: 0.07,
      mildProbability: 0.88,
      severeProbability: 0.05,
      ownerSymptoms: { symptoms: ['mild_swelling'] }
    });

    expect(result.priorityLevel).toBe(ScreeningPriority.MODERATE);
    expect(result.reasons.some((r) => r.includes('MILD'))).toBe(true);
  });

  it('3. High priority for severe lesion classification', () => {
    const result = priorityAssessmentService.evaluate({
      predictedClass: PredictedClass.SEVERE,
      predictionStatus: PredictionStatus.AVAILABLE,
      confidence: 0.91,
      normalProbability: 0.02,
      mildProbability: 0.07,
      severeProbability: 0.91,
      ownerSymptoms: null
    });

    expect(result.priorityLevel).toBe(ScreeningPriority.HIGH);
    expect(result.priorityScore).toBeGreaterThanOrEqual(45);
  });

  it('4. CRITICAL SAFETY GUARDRAIL: Normal AI visual prediction CANNOT override critical owner warning symptoms (inability to stand)', () => {
    const result = priorityAssessmentService.evaluate({
      predictedClass: PredictedClass.NORMAL, // AI saw normal skin
      predictionStatus: PredictionStatus.AVAILABLE,
      confidence: 0.99,
      normalProbability: 0.99,
      mildProbability: 0.005,
      severeProbability: 0.005,
      ownerSymptoms: {
        symptoms: ['inability_to_stand'],
        symptomNotes: 'Cow went down this morning and cannot get up'
      }
    });

    // Must escalate to URGENT_REVIEW despite normal visual prediction
    expect(result.priorityLevel).toBe(ScreeningPriority.URGENT_REVIEW);
    expect(result.reasons.some((r) => r.includes('SAFETY RULE TRIGGERED'))).toBe(true);
    expect(result.reasons.some((r) => r.includes('inability to stand'))).toBe(true);
  });

  it('5. Low confidence or unmounted model weights defaults to MODERATE review', () => {
    const result = priorityAssessmentService.evaluate({
      predictedClass: null,
      predictionStatus: PredictionStatus.MODEL_UNAVAILABLE,
      ownerSymptoms: null
    });

    expect(result.priorityLevel).toBe(ScreeningPriority.MODERATE);
    expect(result.reasons.some((r) => r.includes('MODEL_UNAVAILABLE'))).toBe(true);
  });

  it('6. Longitudinal deterioration elevates score and flags progression', () => {
    const result = priorityAssessmentService.evaluate({
      predictedClass: PredictedClass.MILD,
      predictionStatus: PredictionStatus.AVAILABLE,
      confidence: 0.85,
      hasDeterioratedFromHistory: true,
      ownerSymptoms: null
    });

    expect(result.reasons.some((r) => r.includes('Longitudinal history shows progression'))).toBe(true);
  });
});

