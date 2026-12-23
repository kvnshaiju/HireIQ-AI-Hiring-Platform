import { PrismaClient, UserRole, JobStatus, ApplicationStatus, InterviewType } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Clean up existing data
  await prisma.aIEvaluation.deleteMany();
  await prisma.interview.deleteMany();
  await prisma.application.deleteMany();
  await prisma.candidateSkill.deleteMany();
  await prisma.jobSkill.deleteMany();
  await prisma.candidate.deleteMany();
  await prisma.job.deleteMany();
  await prisma.user.deleteMany();
  await prisma.organization.deleteMany();
  await prisma.skill.deleteMany();

  // Create organization
  const org = await prisma.organization.create({
    data: {
      name: 'Acme Corp',
      plan: 'professional',
      settings: { theme: 'default', notifications: true },
    },
  });

  console.log('✅ Organization created:', org.name);

  const passwordHash = await bcrypt.hash('password123', 12);

  // Create recruiters
  const recruiter1 = await prisma.user.create({
    data: {
      email: 'recruiter@acme.com',
      passwordHash,
      fullName: 'Sarah Johnson',
      role: UserRole.RECRUITER,
      orgId: org.id,
    },
  });

  const recruiter2 = await prisma.user.create({
    data: {
      email: 'recruiter2@acme.com',
      passwordHash,
      fullName: 'Mike Chen',
      role: UserRole.HIRING_MANAGER,
      orgId: org.id,
    },
  });

  console.log('✅ Recruiters created');

  // Create candidate users
  const candidateUsers = await Promise.all([
    prisma.user.create({
      data: {
        email: 'candidate1@example.com',
        passwordHash,
        fullName: 'Alex Rivera',
        role: UserRole.CANDIDATE,
      },
    }),
    prisma.user.create({
      data: {
        email: 'candidate2@example.com',
        passwordHash,
        fullName: 'Jordan Kim',
        role: UserRole.CANDIDATE,
      },
    }),
    prisma.user.create({
      data: {
        email: 'candidate3@example.com',
        passwordHash,
        fullName: 'Taylor Morgan',
        role: UserRole.CANDIDATE,
      },
    }),
  ]);

  // Create skills
  const skillNames = [
    'Python', 'JavaScript', 'React', 'Node.js', 'PostgreSQL',
    'Docker', 'Figma', 'Product Strategy', 'Data Analysis', 'Machine Learning',
    'TypeScript', 'AWS', 'Kubernetes', 'GraphQL', 'Redis',
  ];

  const skills: Record<string, { id: string; name: string }> = {};
  for (const name of skillNames) {
    const skill = await prisma.skill.create({
      data: { name, category: getCategoryForSkill(name) },
    });
    skills[name] = skill;
  }

  console.log('✅ Skills created');

  // Create candidate profiles
  const candidates = await Promise.all([
    prisma.candidate.create({
      data: {
        userId: candidateUsers[0].id,
        skills: ['Python', 'JavaScript', 'React', 'Node.js', 'PostgreSQL'],
        experienceYears: 5,
        parsedResume: {
          contact: { name: 'Alex Rivera', email: 'candidate1@example.com' },
          skills: ['Python', 'JavaScript', 'React', 'Node.js', 'PostgreSQL'],
          total_years_experience: 5,
          work_experience: [
            {
              company: 'TechCorp',
              title: 'Senior Software Engineer',
              start_date: '2020-01',
              end_date: '2024-01',
              description: 'Led development of microservices architecture',
            },
          ],
        },
      },
    }),
    prisma.candidate.create({
      data: {
        userId: candidateUsers[1].id,
        skills: ['Figma', 'Product Strategy', 'Data Analysis', 'JavaScript'],
        experienceYears: 4,
        parsedResume: {
          contact: { name: 'Jordan Kim', email: 'candidate2@example.com' },
          skills: ['Figma', 'Product Strategy', 'Data Analysis'],
          total_years_experience: 4,
        },
      },
    }),
    prisma.candidate.create({
      data: {
        userId: candidateUsers[2].id,
        skills: ['Python', 'Machine Learning', 'Data Analysis', 'PostgreSQL', 'Docker'],
        experienceYears: 6,
        parsedResume: {
          contact: { name: 'Taylor Morgan', email: 'candidate3@example.com' },
          skills: ['Python', 'Machine Learning', 'Data Analysis'],
          total_years_experience: 6,
        },
      },
    }),
  ]);

  // Add candidate skills
  for (const [idx, candidate] of candidates.entries()) {
    const candidateSkillNames = (candidate.skills as string[]);
    for (const skillName of candidateSkillNames) {
      if (skills[skillName]) {
        await prisma.candidateSkill.create({
          data: {
            candidateId: candidate.id,
            skillId: skills[skillName].id,
            proficiency: 'intermediate',
            yearsExperience: Math.floor(Math.random() * 4) + 1,
          },
        });
      }
    }
  }

  console.log('✅ Candidates created');

  // Create jobs
  const jobsData = [
    {
      title: 'Senior Software Engineer',
      description: 'We are looking for a Senior Software Engineer to join our growing team. You will design and build scalable backend services and work closely with product and design teams.',
      requirements: { minExperience: 4, education: 'Bachelor\'s in CS or equivalent', skills: ['Python', 'Node.js', 'PostgreSQL'] },
      status: JobStatus.OPEN,
      location: 'San Francisco, CA',
      remoteType: 'hybrid',
      salaryMin: 140000,
      salaryMax: 180000,
      skills: ['Python', 'Node.js', 'PostgreSQL', 'Docker', 'AWS'],
    },
    {
      title: 'Product Manager',
      description: 'Join our product team to define and execute the product roadmap. You will work with engineering, design, and business stakeholders to deliver exceptional user experiences.',
      requirements: { minExperience: 3, education: 'Bachelor\'s degree', skills: ['Product Strategy', 'Data Analysis'] },
      status: JobStatus.OPEN,
      location: 'New York, NY',
      remoteType: 'remote',
      salaryMin: 120000,
      salaryMax: 160000,
      skills: ['Product Strategy', 'Data Analysis', 'Figma'],
    },
    {
      title: 'Data Scientist',
      description: 'We need a Data Scientist to build ML models that power our recommendation engine and analytics platform. You will work with large datasets and deploy models to production.',
      requirements: { minExperience: 3, education: 'Master\'s in Data Science or related', skills: ['Python', 'Machine Learning'] },
      status: JobStatus.OPEN,
      location: 'Austin, TX',
      remoteType: 'remote',
      salaryMin: 130000,
      salaryMax: 170000,
      skills: ['Python', 'Machine Learning', 'Data Analysis', 'PostgreSQL'],
    },
    {
      title: 'DevOps Engineer',
      description: 'Looking for a DevOps Engineer to manage our cloud infrastructure, CI/CD pipelines, and ensure high availability of our services.',
      requirements: { minExperience: 3, education: 'Bachelor\'s in CS or equivalent', skills: ['Docker', 'Kubernetes', 'AWS'] },
      status: JobStatus.PAUSED,
      location: 'Seattle, WA',
      remoteType: 'hybrid',
      salaryMin: 125000,
      salaryMax: 165000,
      skills: ['Docker', 'Kubernetes', 'AWS', 'Python'],
    },
    {
      title: 'UX Designer',
      description: 'We are seeking a talented UX Designer to create intuitive and beautiful user experiences for our platform. You will conduct user research and translate insights into designs.',
      requirements: { minExperience: 2, education: 'Bachelor\'s in Design or equivalent', skills: ['Figma'] },
      status: JobStatus.CLOSED,
      location: 'Los Angeles, CA',
      remoteType: 'onsite',
      salaryMin: 90000,
      salaryMax: 130000,
      skills: ['Figma', 'Product Strategy'],
    },
  ];

  const jobs = [];
  for (const jobData of jobsData) {
    const { skills: jobSkillNames, ...rest } = jobData;
    const job = await prisma.job.create({
      data: {
        ...rest,
        orgId: org.id,
        createdById: recruiter1.id,
      },
    });

    for (const skillName of jobSkillNames) {
      if (skills[skillName]) {
        await prisma.jobSkill.create({
          data: {
            jobId: job.id,
            skillId: skills[skillName].id,
            required: true,
            weight: 1.0,
          },
        });
      }
    }

    jobs.push(job);
  }

  console.log('✅ Jobs created');

  // Create applications (3 per job)
  const applicationStatuses = [
    ApplicationStatus.SCREENED,
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.APPLIED,
  ];

  const matchScores = [0.87, 0.72, 0.55];

  for (let jobIdx = 0; jobIdx < jobs.length; jobIdx++) {
    for (let candIdx = 0; candIdx < candidates.length; candIdx++) {
      const application = await prisma.application.create({
        data: {
          jobId: jobs[jobIdx].id,
          candidateId: candidates[candIdx].id,
          status: applicationStatuses[candIdx % applicationStatuses.length],
          matchScore: matchScores[candIdx % matchScores.length],
          rank: candIdx + 1,
          source: ['linkedin', 'direct', 'referral'][candIdx % 3],
          shortlistReason: candIdx === 0 ? 'Strong technical background with relevant experience in required technologies.' : null,
        },
      });

      // Add AI evaluations for screened/shortlisted applications
      if (application.status !== ApplicationStatus.APPLIED) {
        await prisma.aIEvaluation.create({
          data: {
            applicationId: application.id,
            evalType: 'resume_screening',
            scores: {
              skill_match: matchScores[candIdx % matchScores.length],
              experience_relevance: 0.8,
              seniority_fit: 0.75,
              education_match: 0.7,
              achievement_quality: 0.65,
            },
            reasoning: {
              skill_match: 'Candidate has strong overlap with required technical skills.',
              experience_relevance: 'Work history aligns well with the role requirements.',
              overall: 'Good candidate with relevant background.',
            },
            confidence: 0.85,
            modelVersion: 'gpt-4o',
            flags: [],
          },
        });
      }
    }
  }

  console.log('✅ Applications and evaluations created');
  console.log('\n🎉 Seed complete!');
  console.log('\nTest credentials:');
  console.log('  Recruiter: recruiter@acme.com / password123');
  console.log('  Recruiter: recruiter2@acme.com / password123');
  console.log('  Candidate: candidate1@example.com / password123');
  console.log('  Candidate: candidate2@example.com / password123');
  console.log('  Candidate: candidate3@example.com / password123');
}

function getCategoryForSkill(name: string): string {
  const categories: Record<string, string> = {
    Python: 'programming',
    JavaScript: 'programming',
    TypeScript: 'programming',
    React: 'frontend',
    'Node.js': 'backend',
    PostgreSQL: 'database',
    Redis: 'database',
    Docker: 'devops',
    Kubernetes: 'devops',
    AWS: 'cloud',
    GraphQL: 'api',
    Figma: 'design',
    'Product Strategy': 'product',
    'Data Analysis': 'data',
    'Machine Learning': 'ai',
  };
  return categories[name] ?? 'other';
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
