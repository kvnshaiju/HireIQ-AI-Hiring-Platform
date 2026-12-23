import axios, { AxiosInstance } from 'axios';
import crypto from 'crypto';
import { config } from '../config';
import { logger } from '../lib/logger';
import { cacheGet, cacheSet } from '../lib/redis';

class AIClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: config.AI_SERVICE_URL,
      timeout: 120_000, // 2 minutes for AI calls
      headers: { 'Content-Type': 'application/json' },
    });

    this.client.interceptors.response.use(
      (res) => res,
      (err) => {
        logger.error('AI service error', {
          url: err.config?.url,
          status: err.response?.status,
          data: err.response?.data,
        });
        throw err;
      }
    );
  }

  private cacheKey(endpoint: string, payload: unknown): string {
    const hash = crypto
      .createHash('sha256')
      .update(endpoint + JSON.stringify(payload))
      .digest('hex');
    return `ai_cache:${hash}`;
  }

  async processResume(fileBase64: string, mimeType: string): Promise<unknown> {
    const { data } = await this.client.post('/resume/process', {
      file_base64: fileBase64,
      mime_type: mimeType,
    });
    return data;
  }

  async evaluateResume(parsedResume: unknown, job: unknown): Promise<unknown> {
    const payload = { parsed_resume: parsedResume, job };
    const cacheKey = this.cacheKey('/resume/evaluate', payload);

    const cached = await cacheGet(cacheKey);
    if (cached) {
      logger.debug('AI cache hit', { endpoint: '/resume/evaluate' });
      return cached;
    }

    const { data } = await this.client.post('/resume/evaluate', payload);
    await cacheSet(cacheKey, data, 3600); // 1 hour TTL
    return data;
  }

  async computeMatchScore(
    candidateEmbedding: number[],
    jobEmbedding: number[],
    candidateSkills: string[],
    requiredSkills: unknown[]
  ): Promise<unknown> {
    const payload = {
      candidate_embedding: candidateEmbedding,
      job_embedding: jobEmbedding,
      candidate_skills: candidateSkills,
      required_skills: requiredSkills,
    };
    const cacheKey = this.cacheKey('/matching/score', payload);

    const cached = await cacheGet(cacheKey);
    if (cached) return cached;

    const { data } = await this.client.post('/matching/score', payload);
    await cacheSet(cacheKey, data, 3600);
    return data;
  }

  async upsertCandidateVector(
    candidateId: string,
    embedding: number[],
    metadata: Record<string, unknown>
  ): Promise<void> {
    await this.client.post('/matching/upsert', {
      candidate_id: candidateId,
      embedding,
      metadata,
    });
  }

  async rankCandidates(jobEmbedding: number[], topK = 100): Promise<unknown[]> {
    const { data } = await this.client.post('/matching/rank', {
      job_embedding: jobEmbedding,
      top_k: topK,
    });
    return data.results ?? [];
  }

  async generateQuestions(
    jobTitle: string,
    dimensions: string[],
    candidateSummary: string
  ): Promise<unknown[]> {
    const { data } = await this.client.post('/interview/questions', {
      job_title: jobTitle,
      dimensions,
      candidate_summary: candidateSummary,
    });
    return data.questions ?? [];
  }

  async evaluateInterview(
    transcript: unknown[],
    jobTitle: string
  ): Promise<unknown> {
    const { data } = await this.client.post('/interview/evaluate', {
      transcript,
      job_title: jobTitle,
    });
    return data;
  }

  async analyzeJobDescription(jdText: string): Promise<unknown> {
    const payload = { jd_text: jdText };
    const cacheKey = this.cacheKey('/jd/analyze', payload);

    const cached = await cacheGet(cacheKey);
    if (cached) return cached;

    const { data } = await this.client.post('/jd/analyze', payload);
    await cacheSet(cacheKey, data, 3600);
    return data;
  }

  async monitorBias(jobId: string, applications: unknown[]): Promise<unknown> {
    const { data } = await this.client.post('/analytics/bias', {
      job_id: jobId,
      applications,
    });
    return data;
  }

  async predictSuccess(candidateData: unknown, jobData: unknown): Promise<unknown> {
    const payload = { candidate: candidateData, job: jobData };
    const cacheKey = this.cacheKey('/analytics/predict', payload);

    const cached = await cacheGet(cacheKey);
    if (cached) return cached;

    const { data } = await this.client.post('/analytics/predict', payload);
    await cacheSet(cacheKey, data, 3600);
    return data;
  }

  async generateFeedback(jobTitle: string, evaluation: unknown): Promise<string> {
    const { data } = await this.client.post('/resume/feedback', {
      job_title: jobTitle,
      evaluation,
    });
    return data.feedback ?? '';
  }
}

export const aiClient = new AIClient();
