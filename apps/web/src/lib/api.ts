import {
  ApiResponse,
  UserSummary,
  Animal,
  TimelineEvent,
  Scan,
  HealthRecord,
  Vaccination,
  Medication,
  Consultation,
  ConsultationMessage,
  ClinicalNote,
  VeterinarianProfile,
  ModelVersion,
  AuditLog,
  UserRole,
  VetVerificationStatus,
  ModelStatus,
  MedicationStatus,
  ConsultationStatus,
  ScreeningPriority,
  ScreeningReport,
  NearbyClinic,
  RankedVeterinarian
} from '@vetvision/shared-types';

export class ApiError extends Error {
  code: string;
  details?: unknown;

  constructor(message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
  }
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(endpoint, {
    ...options,
    headers,
    credentials: 'include' // Transmit HttpOnly session cookie
  });

  let data: ApiResponse<T>;
  try {
    data = await response.json();
  } catch {
    if (response.status >= 500) {
      throw new ApiError(
        'Backend service is temporarily unavailable. Please try again shortly.',
        'BACKEND_UNAVAILABLE'
      );
    }
    throw new ApiError(
      `Network response parse failed (${response.status} ${response.statusText}).`,
      'PARSE_ERROR'
    );
  }

  if (!response.ok || !data.success) {
    let message = data.error?.message || `Request failed with HTTP ${response.status}`;
    if (data.error?.details && Array.isArray(data.error.details) && data.error.details.length > 0) {
      const issueMessages = data.error.details
        .map((d: any) => (d && typeof d === 'object' && d.message ? d.message : String(d)))
        .filter(Boolean)
        .join('. ');
      if (issueMessages) {
        message = issueMessages;
      }
    }

    throw new ApiError(
      message,
      data.error?.code || 'UNKNOWN_ERROR',
      data.error?.details
    );
  }

  return data.data as T;
}

export const api = {
  // --- Auth ---
  auth: {
    login: (credentials: { email: string; password: string }) =>
      request<{ user: UserSummary }>('/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials)
      }),
    register: (payload: any) =>
      request<{ email: string; requireOtp: boolean; cooldownSeconds: number; message: string }>(
        '/api/v1/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload)
        }
      ),
    verifyOtp: (payload: { email: string; otp: string }) =>
      request<{ user: UserSummary }>('/api/v1/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    resendOtp: (payload: { email: string }) =>
      request<{ email: string; cooldownSeconds: number; message: string }>('/api/v1/auth/otp/resend', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    logout: () =>
      request<{ message: string }>('/api/v1/auth/logout', {
        method: 'POST'
      }),
    me: () =>
      request<{ user: UserSummary & { veterinarianProfile?: VeterinarianProfile | null } }>(
        '/api/v1/auth/me'
      ),
    changePassword: (payload: { currentPassword: string; newPassword: string }) =>
      request<{ message: string }>('/api/v1/auth/change-password', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
  },

  // --- Animals ---
  animals: {
    list: () => request<{ animals: Animal[] }>('/api/v1/animals'),
    getById: (id: string) => request<{ animal: Animal }>('/api/v1/animals/' + id),
    create: (payload: any) =>
      request<{ animal: Animal }>('/api/v1/animals', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    update: (id: string, payload: any) =>
      request<{ animal: Animal }>('/api/v1/animals/' + id, {
        method: 'PUT',
        body: JSON.stringify(payload)
      }),
    delete: (id: string) =>
      request<{ message: string }>('/api/v1/animals/' + id, {
        method: 'DELETE'
      }),
    getTimeline: (id: string) =>
      request<{ animal: Partial<Animal>; stats: any; events: TimelineEvent[] }>(
        '/api/v1/animals/' + id + '/timeline'
      )
  },

  // --- Health Records & Clinical Care ---
  health: {
    listRecords: (animalId: string) =>
      request<{ records: HealthRecord[] }>('/api/v1/animals/' + animalId + '/health'),
    createRecord: (animalId: string, payload: any) =>
      request<{ record: HealthRecord }>('/api/v1/animals/' + animalId + '/health', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    listVaccinations: (animalId: string) =>
      request<{ vaccinations: Vaccination[] }>('/api/v1/animals/' + animalId + '/vaccinations'),
    createVaccination: (animalId: string, payload: any) =>
      request<{ vaccination: Vaccination }>('/api/v1/animals/' + animalId + '/vaccinations', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    listMedications: (animalId: string) =>
      request<{ medications: Medication[] }>('/api/v1/animals/' + animalId + '/medications'),
    createMedication: (animalId: string, payload: any) =>
      request<{ medication: Medication }>('/api/v1/animals/' + animalId + '/medications', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    updateMedicationStatus: (medicationId: string, status: MedicationStatus) =>
      request<{ medication: Medication }>('/api/v1/medications/' + medicationId + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ status })
      })
  },

  // --- Scans & AI Inference ---
  scans: {
    upload: (animalId: string, formData: FormData) =>
      request<{ scan: Scan }>('/api/v1/animals/' + animalId + '/scans', {
        method: 'POST',
        body: formData
      }),
    listForAnimal: (animalId: string) =>
      request<{ scans: Scan[] }>('/api/v1/animals/' + animalId + '/scans'),
    listRecent: () => request<{ scans: Scan[] }>('/api/v1/scans/recent'),
    getById: (id: string) => request<{ scan: Scan }>('/api/v1/scans/' + id),
    getReport: (scanId: string) => request<{ report: ScreeningReport }>('/api/v1/scans/' + scanId + '/report'),
    downloadPdfReport: async (scanId: string, filename?: string) => {
      const response = await fetch('/api/v1/scans/' + scanId + '/report/pdf', {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new ApiError('Failed to download PDF report', 'DOWNLOAD_FAILED');
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || `VetVision-Screening-Report-${scanId.slice(0, 8)}.pdf`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    }
  },

  // --- Consultations ---
  consultations: {
    list: (status?: ConsultationStatus, priority?: ScreeningPriority) => {
      const params = new URLSearchParams();
      if (status) params.append('status', status);
      if (priority) params.append('priority', priority);
      const qs = params.toString();
      return request<{ consultations: Consultation[] }>(`/api/v1/consultations${qs ? '?' + qs : ''}`);
    },
    getById: (id: string) =>
      request<{ consultation: Consultation }>('/api/v1/consultations/' + id),
    request: (payload: {
      animalId: string;
      scanId?: string | null;
      subject: string;
      description: string;
      veterinarianId?: string | null;
      priority?: ScreeningPriority;
      scheduledAt?: Date | string | null;
    }) =>
      request<{ consultation: Consultation }>('/api/v1/consultations', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    updateStatus: (
      id: string,
      status: ConsultationStatus,
      extra?: { declineReason?: string; scheduledAt?: Date | string }
    ) =>
      request<{ consultation: Consultation }>('/api/v1/consultations/' + id + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ status, ...extra })
      }),
    schedule: (id: string, scheduledAt: Date | string) =>
      request<{ consultation: Consultation }>('/api/v1/consultations/' + id + '/schedule', {
        method: 'PATCH',
        body: JSON.stringify({ scheduledAt })
      }),
    sendMessage: (id: string, message: string, attachmentId?: string) =>
      request<{ message: ConsultationMessage }>('/api/v1/consultations/' + id + '/messages', {
        method: 'POST',
        body: JSON.stringify({ message, attachmentId })
      }),
    getClinicalNotes: (id: string) =>
      request<{ clinicalNotes: ClinicalNote[] }>('/api/v1/consultations/' + id + '/clinical-notes'),
    createClinicalNote: (
      id: string,
      payload: {
        presentingConcern: string;
        historyObservations?: string | null;
        examinationFindings: string;
        assessment: string;
        recommendations: string;
        followUpDate?: Date | string | null;
        followUpInstructions?: string | null;
        isOwnerVisible?: boolean;
      }
    ) =>
      request<{ clinicalNote: ClinicalNote }>('/api/v1/consultations/' + id + '/clinical-notes', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    updateClinicalNote: (
      id: string,
      noteId: string,
      payload: Partial<{
        presentingConcern: string;
        historyObservations?: string | null;
        examinationFindings: string;
        assessment: string;
        recommendations: string;
        followUpDate?: Date | string | null;
        followUpInstructions?: string | null;
        isOwnerVisible?: boolean;
      }>
    ) =>
      request<{ clinicalNote: ClinicalNote }>(
        `/api/v1/consultations/${id}/clinical-notes/${noteId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload)
        }
      )
  },

  // --- Veterinarians & Discovery ---
  veterinarians: {
    listVerified: () => request<{ veterinarians: VeterinarianProfile[] }>('/api/v1/veterinarians'),
    match: (params: {
      latitude: number;
      longitude: number;
      radiusKm?: number;
      specialization?: string;
      animalId?: string;
      includeDemo?: boolean;
    }) => {
      const q = new URLSearchParams();
      q.append('latitude', params.latitude.toString());
      q.append('longitude', params.longitude.toString());
      if (params.radiusKm) q.append('radiusKm', params.radiusKm.toString());
      if (params.specialization) q.append('specialization', params.specialization);
      if (params.animalId) q.append('animalId', params.animalId);
      if (params.includeDemo !== undefined) q.append('includeDemo', String(params.includeDemo));
      return request<{ veterinarians: RankedVeterinarian[] }>(`/api/v1/veterinarians/match?${q.toString()}`);
    },
    nearbyClinics: (params: { latitude: number; longitude: number; radiusMeters?: number }) => {
      const q = new URLSearchParams();
      q.append('latitude', params.latitude.toString());
      q.append('longitude', params.longitude.toString());
      if (params.radiusMeters) q.append('radiusMeters', params.radiusMeters.toString());
      return request<{ clinics: NearbyClinic[]; source: string }>(`/api/v1/veterinarians/nearby-clinics?${q.toString()}`);
    },
    updateProfile: (payload: {
      licenseNumber?: string;
      specialization?: string;
      experienceYears?: number;
      clinicName?: string | null;
      clinicAddress?: string | null;
      bio?: string | null;
      latitude?: number | null;
      longitude?: number | null;
      serviceRadiusKm?: number;
      isAvailable?: boolean;
      acceptingConsultations?: boolean;
      phone?: string | null;
    }) =>
      request<{ veterinarian: VeterinarianProfile }>('/api/v1/veterinarians/profile', {
        method: 'PUT',
        body: JSON.stringify(payload)
      })
  },

  // --- Admin ---
  admin: {
    listUsers: (page = 1, limit = 20) =>
      request<{ total: number; page: number; limit: number; users: any[] }>(
        `/api/v1/admin/users?page=${page}&limit=${limit}`
      ),
    listVets: (status?: VetVerificationStatus) =>
      request<{ veterinarians: VeterinarianProfile[] }>(
        `/api/v1/admin/veterinarians${status ? '?status=' + status : ''}`
      ),
    verifyVet: (userId: string, status: VetVerificationStatus) =>
      request<{ veterinarianProfile: VeterinarianProfile }>(
        '/api/v1/admin/veterinarians/' + userId + '/verification',
        {
          method: 'PATCH',
          body: JSON.stringify({ status })
        }
      ),
    listModels: () => request<{ models: ModelVersion[] }>('/api/v1/admin/models'),
    createModel: (payload: any) =>
      request<{ model: ModelVersion }>('/api/v1/admin/models', {
        method: 'POST',
        body: JSON.stringify(payload)
      }),
    setModelStatus: (id: string, status: ModelStatus) =>
      request<{ model: ModelVersion }>('/api/v1/admin/models/' + id + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ status })
      }),
    listAuditLogs: (page = 1, limit = 50) =>
      request<{ total: number; page: number; limit: number; logs: AuditLog[] }>(
        `/api/v1/admin/audit-logs?page=${page}&limit=${limit}`
      )
  },

  // --- Health / Telemetry ---
  system: {
    health: () => request<{ status: string; database: string; aiService: string }>('/api/v1/health')
  }
};
