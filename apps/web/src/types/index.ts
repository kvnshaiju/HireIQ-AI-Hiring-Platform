export type UserRole = 'RECRUITER' | 'HIRING_MANAGER' | 'CANDIDATE' | 'ADMIN';
export type JobStatus = 'DRAFT' | 'OPEN' | 'PAUSED' | 'CLOSED';
export type ApplicationStatus =
  | 'APPLIED'
  | 'SCREENED'
  | 'SHORTLISTED'
  | 'INTERVIEWING'
  | 'OFFER'
  | 'HIRED'
  | 'REJECTED'
  | 'WITHDRAWN';
export type InterviewType = 'AI_SCREENING' | 'TECHNICAL' | 'CULTURAL' | 'FINAL';
export type InterviewStatus = 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export interface Organization {
  id: string;
  name: string;
  plan: string;
}

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  orgId: string | null;
  org?: Organization;
  isEmailVerified: boolean;
  createdAt: string;
}

export interface Skill {
  id: string;
  name: string;
  category?: string;
}

export interface JobSkill {
  jobId: string;
  skillId: string;
  skill: Skill;
  required: boolean;
  weight: number;
}

export interface Job {
  id: string;
  title: string;
  description: string;
  requirements: Record<string, unknown>;
  optimizedDescription?: string;
  biasScore?: number;
  effectivenessScore?: number;
  status: JobStatus;
  location?: string;
  remoteType?: string;
  salaryMin?: number;
  salaryMax?: number;
  createdAt: string;
  expiresAt?: string;
  jobSkills: JobSkill[];
  _count?: { applications: number };
}

export interface CandidateSkill {
  candidateId: string;
  skillId: string;
  skill: Skill;
  proficiency?: string;
  yearsExperience?: number;
}

export interface Candidate {
  id: string;
  userId: string;
  user: Pick<User, 'id' | 'fullName' | 'email'>;
  resumeUrl?: string;
  parsedResume?: Record<string, unknown>;
  skills: string[];
  experienceYears: number;
  candidateSkills: CandidateSkill[];
}

export interface AIEvaluation {
  id: string;
  applicationId: string;
  interviewId?: string;
  evalType: string;
  scores: Record<string, number>;
  reasoning: Record<string, string>;
  confidence?: number;
  modelVersion?: string;
  flags: string[];
  createdAt: string;
}

export interface Application {
  id: string;
  jobId: string;
  job: Pick<Job, 'id' | 'title'> & { orgId: string };
  candidateId: string;
  candidate: Candidate;
  status: ApplicationStatus;
  matchScore?: number;
  rank?: number;
  shortlistReason?: string;
  candidateFeedback?: string;
  source?: string;
  appliedAt: string;
  updatedAt: string;
  evaluations: AIEvaluation[];
  resumeDownloadUrl?: string;
}

export interface Interview {
  id: string;
  applicationId: string;
  application: {
    job: Pick<Job, 'id' | 'title'>;
    candidate: Candidate;
  };
  type: InterviewType;
  status: InterviewStatus;
  scheduledAt?: string;
  completedAt?: string;
  durationSecs?: number;
  transcript: Array<{ role: string; content: string; timestamp: string }>;
  evaluations: AIEvaluation[];
  createdAt: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ApiError {
  error: string;
  code: string;
  details?: unknown;
}
