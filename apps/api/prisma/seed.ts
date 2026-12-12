import "dotenv/config";
import {
  AchievementCategory,
  ClassificationSource,
  ExperienceCategory,
  PrismaClient,
  PublicationStatus,
  PublicationType,
  ReviewDecision,
  Role,
  UserStatus
} from "@prisma/client";

const ALLOWED_ENVIRONMENTS = new Set(["development", "test"]);

function assertSafeSeedEnvironment() {
  const nodeEnv = process.env.NODE_ENV ?? "development";
  if (!ALLOWED_ENVIRONMENTS.has(nodeEnv)) {
    throw new Error(
      `Refusing to run development seed in NODE_ENV="${nodeEnv}". Allowed environments: development, test.`
    );
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeDoi(doi: string): string {
  return doi
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .trim()
    .toLowerCase();
}

const FACULTIES = [
  {
    id: "10000000-0000-4000-8000-000000000001",
    code: "FCI",
    name: "Faculty of Computing and Informatics",
    description: "Research and teaching across software systems, intelligence, security, and human-centered computing."
  },
  {
    id: "10000000-0000-4000-8000-000000000002",
    code: "FSE",
    name: "Faculty of Science and Engineering",
    description: "Applied sciences, renewable energy engineering, and biomedical materials research."
  },
  {
    id: "10000000-0000-4000-8000-000000000003",
    code: "FSMS",
    name: "Faculty of Social and Management Sciences",
    description: "Public policy, economics, health systems governance, and organizational studies."
  }
] as const;

const DEPARTMENTS = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    facultyId: FACULTIES[0].id,
    code: "CSC",
    name: "Computer Science",
    description: "Algorithms, distributed computing, cybersecurity, and machine intelligence."
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    facultyId: FACULTIES[0].id,
    code: "IFS",
    name: "Information Systems",
    description: "Socio-technical information systems, digital governance, and human-computer interaction."
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    facultyId: FACULTIES[1].id,
    code: "EEE",
    name: "Electrical and Electronic Engineering",
    description: "Power grids, embedded instrumentation, and communication networks."
  },
  {
    id: "20000000-0000-4000-8000-000000000004",
    facultyId: FACULTIES[1].id,
    code: "BIO",
    name: "Biological Sciences",
    description: "Genomics, environmental microbiology, and computational biology."
  },
  {
    id: "20000000-0000-4000-8000-000000000005",
    facultyId: FACULTIES[2].id,
    code: "ECN",
    name: "Economics",
    description: "Development economics, quantitative policy modeling, and trade analysis."
  },
  {
    id: "20000000-0000-4000-8000-000000000006",
    facultyId: FACULTIES[2].id,
    code: "PUB",
    name: "Public Administration and Policy",
    description: "Institutional reform, urban planning, and public health delivery."
  }
] as const;

// Non-login-enabled fictional administrator record used solely to attribute historical review seed records.
// Phase 05 handles real administrator bootstrap and password hashing.
const REVIEWER_ADMIN_USER = {
  id: "30000000-0000-4000-8000-000000000000",
  email: "seed.reviewer@example.edu",
  role: Role.ADMIN,
  status: UserStatus.INACTIVE
} as const;

const STAFF_RECORDS = [
  {
    userId: "30000000-0000-4000-8000-000000000001",
    staffId: "40000000-0000-4000-8000-000000000001",
    email: "a.okafor@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-CSC-001",
    firstName: "Amara",
    lastName: "Okafor",
    academicTitle: "Prof.",
    departmentId: DEPARTMENTS[0].id,
    academicRank: "Professor",
    biography: "Researches interpretable machine learning and dependable distributed software architectures.",
    orcid: "0000-0002-1825-0097",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000002",
    staffId: "40000000-0000-4000-8000-000000000002",
    email: "d.mensah@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-CSC-002",
    firstName: "Daniel",
    lastName: "Mensah",
    academicTitle: "Dr.",
    departmentId: DEPARTMENTS[0].id,
    academicRank: "Senior Lecturer",
    biography: "Focuses on applied cryptography, network intrusion detection, and secure cloud deployments.",
    orcid: "0000-0002-1825-0101",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000003",
    staffId: "40000000-0000-4000-8000-000000000003",
    email: "f.bello@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-IFS-001",
    firstName: "Farida",
    lastName: "Bello",
    academicTitle: "Dr.",
    departmentId: DEPARTMENTS[1].id,
    academicRank: "Associate Professor",
    biography: "Investigates accessible digital public services and human-computer interaction in low-bandwidth settings.",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000004",
    staffId: "40000000-0000-4000-8000-000000000004",
    email: "k.adeyemi@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-IFS-002",
    firstName: "Kola",
    lastName: "Adeyemi",
    academicTitle: "Mr.",
    departmentId: DEPARTMENTS[1].id,
    academicRank: "Lecturer I",
    biography: "Works on institutional knowledge graphs, research data governance, and information retrieval.",
    publicEmail: false,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000005",
    staffId: "40000000-0000-4000-8000-000000000005",
    email: "m.lin@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-EEE-001",
    firstName: "Mei",
    lastName: "Lin",
    academicTitle: "Prof.",
    departmentId: DEPARTMENTS[2].id,
    academicRank: "Professor",
    biography: "Leads microgrid resilience modeling and solar-storage integration for campus and rural power systems.",
    orcid: "0000-0002-1825-0105",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000006",
    staffId: "40000000-0000-4000-8000-000000000006",
    email: "s.ibrahim@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-EEE-002",
    firstName: "Sadiq",
    lastName: "Ibrahim",
    academicTitle: "Dr.",
    departmentId: DEPARTMENTS[2].id,
    academicRank: "Senior Lecturer",
    biography: "Designs low-power sensor networks and edge telemetry hardware for environmental monitoring.",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000007",
    staffId: "40000000-0000-4000-8000-000000000007",
    email: "c.nwosu@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-BIO-001",
    firstName: "Chidinma",
    lastName: "Nwosu",
    academicTitle: "Prof.",
    departmentId: DEPARTMENTS[3].id,
    academicRank: "Professor",
    biography: "Studies microbial ecology, antimicrobial resistance surveillance, and bioinformatics pipelines.",
    orcid: "0000-0002-1825-0107",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000008",
    staffId: "40000000-0000-4000-8000-000000000008",
    email: "t.hassan@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-BIO-002",
    firstName: "Tariq",
    lastName: "Hassan",
    academicTitle: "Dr.",
    departmentId: DEPARTMENTS[3].id,
    academicRank: "Lecturer I",
    biography: "Applies statistical genomics and ecological modeling to freshwater watershed conservation.",
    publicEmail: false,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000009",
    staffId: "40000000-0000-4000-8000-000000000009",
    email: "e.alvarez@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-ECN-001",
    firstName: "Elena",
    lastName: "Alvarez",
    academicTitle: "Dr.",
    departmentId: DEPARTMENTS[4].id,
    academicRank: "Associate Professor",
    biography: "Examines regional trade resilience, agricultural price shocks, and econometric forecasting.",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000010",
    staffId: "40000000-0000-4000-8000-000000000010",
    email: "o.balogun@example.edu",
    status: UserStatus.INACTIVE,
    staffCode: "UNI-ECN-002",
    firstName: "Olumide",
    lastName: "Balogun",
    academicTitle: "Dr.",
    departmentId: DEPARTMENTS[4].id,
    academicRank: "Senior Lecturer",
    biography: "Researches digital financial inclusion and household labor market dynamics.",
    publicEmail: false,
    isProfilePublic: false
  },
  {
    userId: "30000000-0000-4000-8000-000000000011",
    staffId: "40000000-0000-4000-8000-000000000011",
    email: "h.suleiman@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-PUB-001",
    firstName: "Halima",
    lastName: "Suleiman",
    academicTitle: "Prof.",
    departmentId: DEPARTMENTS[5].id,
    academicRank: "Professor",
    biography: "Specializes in municipal governance, public health infrastructure equity, and evidence-based policy.",
    publicEmail: true,
    isProfilePublic: true
  },
  {
    userId: "30000000-0000-4000-8000-000000000012",
    staffId: "40000000-0000-4000-8000-000000000012",
    email: "r.patel@example.edu",
    status: UserStatus.INVITED,
    staffCode: "UNI-PUB-002",
    firstName: "Rohan",
    lastName: "Patel",
    academicTitle: "Dr.",
    departmentId: DEPARTMENTS[5].id,
    academicRank: "Lecturer II",
    biography: "Studies urban transport policy, civic data transparency, and emergency response coordination.",
    publicEmail: true,
    isProfilePublic: true
  }
] as const;

const QUALIFICATIONS = [
  { id: "50000000-0000-4000-8000-000000000001", staffIndex: 0, degree: "Ph.D.", fieldOfStudy: "Computer Science", institution: "Northbridge Institute of Technology", year: 2014 },
  { id: "50000000-0000-4000-8000-000000000002", staffIndex: 0, degree: "M.Sc.", fieldOfStudy: "Software Engineering", institution: "Westfield University", year: 2010 },
  { id: "50000000-0000-4000-8000-000000000003", staffIndex: 1, degree: "Ph.D.", fieldOfStudy: "Information Security", institution: "Harborview University", year: 2017 },
  { id: "50000000-0000-4000-8000-000000000004", staffIndex: 1, degree: "M.Sc.", fieldOfStudy: "Computer Networks", institution: "Central Technical University", year: 2013 },
  { id: "50000000-0000-4000-8000-000000000005", staffIndex: 2, degree: "Ph.D.", fieldOfStudy: "Human-Computer Interaction", institution: "Lakeview University", year: 2016 },
  { id: "50000000-0000-4000-8000-000000000006", staffIndex: 2, degree: "M.Sc.", fieldOfStudy: "Information Systems", institution: "Eastgate University", year: 2012 },
  { id: "50000000-0000-4000-8000-000000000007", staffIndex: 3, degree: "M.Sc.", fieldOfStudy: "Information Science", institution: "Westfield University", year: 2019 },
  { id: "50000000-0000-4000-8000-000000000008", staffIndex: 4, degree: "Ph.D.", fieldOfStudy: "Electrical Engineering", institution: "Pacific Polytechnic University", year: 2012 },
  { id: "50000000-0000-4000-8000-000000000009", staffIndex: 4, degree: "M.Eng.", fieldOfStudy: "Power Systems", institution: "Pacific Polytechnic University", year: 2008 },
  { id: "50000000-0000-4000-8000-000000000010", staffIndex: 5, degree: "Ph.D.", fieldOfStudy: "Embedded Systems", institution: "Midland Engineering College", year: 2018 },
  { id: "50000000-0000-4000-8000-000000000011", staffIndex: 6, degree: "Ph.D.", fieldOfStudy: "Microbiology", institution: "Riverdale University", year: 2011 },
  { id: "50000000-0000-4000-8000-000000000012", staffIndex: 6, degree: "M.Sc.", fieldOfStudy: "Molecular Biology", institution: "Riverdale University", year: 2007 },
  { id: "50000000-0000-4000-8000-000000000013", staffIndex: 7, degree: "Ph.D.", fieldOfStudy: "Bioinformatics", institution: "Southshore University", year: 2020 },
  { id: "50000000-0000-4000-8000-000000000014", staffIndex: 8, degree: "Ph.D.", fieldOfStudy: "Economics", institution: "Capital School of Economics", year: 2015 },
  { id: "50000000-0000-4000-8000-000000000015", staffIndex: 8, degree: "M.Sc.", fieldOfStudy: "Econometrics", institution: "Capital School of Economics", year: 2011 },
  { id: "50000000-0000-4000-8000-000000000016", staffIndex: 9, degree: "Ph.D.", fieldOfStudy: "Development Economics", institution: "Hillcrest University", year: 2016 },
  { id: "50000000-0000-4000-8000-000000000017", staffIndex: 10, degree: "Ph.D.", fieldOfStudy: "Public Policy", institution: "Civic Studies University", year: 2013 },
  { id: "50000000-0000-4000-8000-000000000018", staffIndex: 10, degree: "M.P.A.", fieldOfStudy: "Public Administration", institution: "Civic Studies University", year: 2009 },
  { id: "50000000-0000-4000-8000-000000000019", staffIndex: 11, degree: "Ph.D.", fieldOfStudy: "Urban Policy", institution: "Metro Institute of Governance", year: 2021 },
  { id: "50000000-0000-4000-8000-000000000020", staffIndex: 11, degree: "M.Sc.", fieldOfStudy: "Urban Planning", institution: "Metro Institute of Governance", year: 2017 }
] as const;

const RESEARCH_AREAS = [
  { id: "60000000-0000-4000-8000-000000000001", slug: "artificial-intelligence", name: "Artificial Intelligence", description: "Intelligent computational systems, reasoning, natural language processing, computer vision, and automated decision making.", aliases: ["AI", "intelligent systems", "natural language processing", "NLP", "knowledge representation"] },
  { id: "60000000-0000-4000-8000-000000000002", slug: "software-engineering", name: "Software Engineering", description: "Design, architecture, verification, testing, maintenance, and reliability of complex software systems.", aliases: ["software architecture", "software testing", "DevOps", "reliable software"] },
  { id: "60000000-0000-4000-8000-000000000003", slug: "cybersecurity", name: "Cybersecurity", description: "Protection of digital systems, applications, networks, and information against vulnerabilities, unauthorized access, and cyber threats.", aliases: ["information security", "application security", "network security", "cryptography", "threat detection"] },
  { id: "60000000-0000-4000-8000-000000000004", slug: "data-science", name: "Data Science", description: "Statistical modeling, predictive analytics, data mining, and large-scale data engineering pipelines.", aliases: ["data analytics", "statistical modeling", "big data", "data mining"] },
  { id: "60000000-0000-4000-8000-000000000005", slug: "computer-networks", name: "Computer Networks", description: "Communication protocols, wireless and edge networking, routing architectures, and network telemetry.", aliases: ["networking", "wireless communications", "edge networking", "network protocols"] },
  { id: "60000000-0000-4000-8000-000000000006", slug: "information-systems", name: "Information Systems", description: "Enterprise information architectures, socio-technical digital services, knowledge management, and digital governance.", aliases: ["digital governance", "enterprise systems", "knowledge graphs", "information management"] },
  { id: "60000000-0000-4000-8000-000000000007", slug: "human-computer-interaction", name: "Human-Computer Interaction", description: "Usability engineering, digital accessibility, user experience research, and socio-technical interface design.", aliases: ["HCI", "accessibility", "usability", "UX research", "user interface design"] },
  { id: "60000000-0000-4000-8000-000000000008", slug: "cloud-computing", name: "Cloud Computing", description: "Distributed cloud infrastructure, virtualization, container orchestration, and fault-tolerant backend services.", aliases: ["distributed systems", "cloud infrastructure", "fault tolerance", "microservices"] },
  { id: "60000000-0000-4000-8000-000000000009", slug: "renewable-energy-systems", name: "Renewable Energy Systems", description: "Solar photovoltaic microgrids, wind energy, battery energy storage, electrical power grids, and clean energy engineering.", aliases: ["solar photovoltaic", "microgrids", "energy storage", "power systems", "electrical engineering"] },
  { id: "60000000-0000-4000-8000-000000000010", slug: "embedded-systems", name: "Embedded Systems", description: "Low-power hardware instrumentation, microcontroller firmware, Internet of Things sensor nodes, and real-time systems.", aliases: ["IoT", "Internet of Things", "sensor networks", "microcontrollers", "hardware instrumentation"] },
  { id: "60000000-0000-4000-8000-000000000011", slug: "bioinformatics", name: "Bioinformatics", description: "Computational genomics, biological sequence analysis, molecular modeling, and medical informatics.", aliases: ["computational biology", "genomics", "medical informatics", "DNA sequence analysis"] },
  { id: "60000000-0000-4000-8000-000000000012", slug: "environmental-science", name: "Environmental Science", description: "Watershed ecology, climate resilience, water quality monitoring, pollution control, and ecosystem conservation.", aliases: ["ecology", "hydrology", "climate resilience", "water quality", "conservation"] },
  { id: "60000000-0000-4000-8000-000000000013", slug: "development-economics", name: "Development Economics", description: "Macroeconomic resilience, international trade, poverty reduction, public finance, and financial inclusion.", aliases: ["economics", "financial inclusion", "macroeconomics", "policy modeling"] },
  { id: "60000000-0000-4000-8000-000000000014", slug: "public-policy-and-health", name: "Public Policy and Health Systems", description: "Public health, epidemiology, disease surveillance, healthcare delivery, urban governance, and equitable public service policy.", aliases: ["public health", "epidemiology", "health systems", "urban governance", "immunization"] },
  { id: "60000000-0000-4000-8000-000000000015", slug: "machine-learning", name: "Machine Learning", description: "Statistical learning algorithms, deep neural networks, supervised and unsupervised pattern recognition, and predictive modeling.", aliases: ["ML", "deep learning", "neural networks", "anomaly detection", "explainable AI"] },
  { id: "60000000-0000-4000-8000-000000000016", slug: "financial-technology", name: "Financial Technology", description: "Digital banking, electronic payment systems, financial fraud detection, algorithmic finance, and regulatory technology.", aliases: ["FinTech", "mobile banking", "digital payments", "payment fraud"] },
  { id: "60000000-0000-4000-8000-000000000017", slug: "agricultural-science", name: "Agricultural Science", description: "Crop production, agronomy, soil fertility, sustainable farming, precision irrigation, and food security.", aliases: ["agronomy", "crop yield", "soil science", "precision agriculture", "food security"] },
  { id: "60000000-0000-4000-8000-000000000018", slug: "education", name: "Education", description: "Curriculum design, higher education pedagogy, formative assessment, educational technology, and student learning outcomes.", aliases: ["pedagogy", "curriculum", "higher education", "educational technology", "learning outcomes"] }
] as const;

interface SeedAuthor {
  staffIndex?: number;
  name: string;
  position: number;
  isCorresponding?: boolean;
}

interface SeedPublication {
  id: string;
  title: string;
  abstract: string;
  type: PublicationType;
  year: number;
  venue: string;
  doi?: string;
  url?: string;
  keywords: string[];
  status: PublicationStatus;
  submittedByIndex: number;
  authors: SeedAuthor[];
  areas: Array<{ areaIndex: number; primary?: boolean; source?: ClassificationSource; isConfirmed?: boolean }>;
  review?: { decision: ReviewDecision; notes?: string; reason?: string; reviewedAt: string };
}

const PUBLICATIONS: SeedPublication[] = [
  {
    id: "70000000-0000-4000-8000-000000000001",
    title: "Interpretable Anomaly Detection in Campus Distributed Computing Clusters",
    abstract: "Evaluates lightweight explainable models for detecting faults across heterogeneous academic compute clusters without imposing telemetry bottlenecks.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2024,
    venue: "Journal of Reliable Computing Systems",
    doi: "https://doi.org/10.5555/aspras.2024.0001",
    keywords: ["explainable ai", "distributed systems", "fault detection"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 0,
    authors: [
      { staffIndex: 0, name: "Amara Okafor", position: 1, isCorresponding: true },
      { staffIndex: 1, name: "Daniel Mensah", position: 2 }
    ],
    areas: [
      { areaIndex: 0, primary: true },
      { areaIndex: 7 }
    ],
    review: { decision: ReviewDecision.VERIFIED, notes: "DOI and venue verified.", reviewedAt: "2024-09-14T10:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000002",
    title: "Zero-Trust Segmentation for University Research Data Repositories",
    abstract: "Presents a practical micro-segmentation architecture for isolating sensitive research datasets while preserving collaborative access across faculties.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2024,
    venue: "International Symposium on Applied Cybersecurity",
    doi: "10.5555/aspras.2024.0002",
    keywords: ["zero trust", "research infrastructure", "network security"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 1,
    authors: [
      { staffIndex: 1, name: "Daniel Mensah", position: 1, isCorresponding: true },
      { staffIndex: 3, name: "Kola Adeyemi", position: 2 },
      { name: "Claire Moreau", position: 3 }
    ],
    areas: [
      { areaIndex: 2, primary: true },
      { areaIndex: 4 }
    ],
    review: { decision: ReviewDecision.VERIFIED, notes: "Proceedings confirmed.", reviewedAt: "2024-10-02T11:30:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000003",
    title: "Accessible Digital Portal Patterns for Low-Bandwidth Academic Communities",
    abstract: "Analyzes progressive enhancement and keyboard-first navigation patterns for institutional portals serving students and researchers over constrained connections.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2023,
    venue: "Transactions on Inclusive Information Systems",
    doi: "10.5555/aspras.2023.0003",
    keywords: ["accessibility", "low-bandwidth", "portal design"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 2,
    authors: [
      { staffIndex: 2, name: "Farida Bello", position: 1, isCorresponding: true },
      { staffIndex: 3, name: "Kola Adeyemi", position: 2 }
    ],
    areas: [
      { areaIndex: 6, primary: true },
      { areaIndex: 5 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2023-11-20T09:15:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000004",
    title: "Hybrid Solar-Storage Microgrid Dispatch Under Intermittent Campus Demand",
    abstract: "Formulates a robust dispatch schedule for campus microgrids combining photovoltaic generation, lithium storage, and priority laboratory loads.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2025,
    venue: "Sustainable Energy Engineering Review",
    doi: "10.5555/aspras.2025.0004",
    keywords: ["microgrids", "solar storage", "load dispatch"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 4,
    authors: [
      { staffIndex: 4, name: "Mei Lin", position: 1, isCorresponding: true },
      { staffIndex: 5, name: "Sadiq Ibrahim", position: 2 },
      { staffIndex: 0, name: "Amara Okafor", position: 3 }
    ],
    areas: [
      { areaIndex: 8, primary: true },
      { areaIndex: 0 }
    ],
    review: { decision: ReviewDecision.VERIFIED, notes: "Cross-faculty collaboration verified.", reviewedAt: "2025-03-10T14:20:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000005",
    title: "Low-Power LoRa Telemetry Nodes for Continuous River Basin Monitoring",
    abstract: "Details an open-hardware sensor node capable of multi-month autonomous water quality reporting across remote watershed stations.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2024,
    venue: "Conference on Embedded Environmental Instrumentation",
    doi: "10.5555/aspras.2024.0005",
    keywords: ["lora", "sensor networks", "watershed monitoring"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 5,
    authors: [
      { staffIndex: 5, name: "Sadiq Ibrahim", position: 1, isCorresponding: true },
      { staffIndex: 7, name: "Tariq Hassan", position: 2 },
      { name: "Jonas Bergstrom", position: 3 }
    ],
    areas: [
      { areaIndex: 9, primary: true },
      { areaIndex: 11 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2024-08-05T13:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000006",
    title: "Metagenomic Surveillance of Antimicrobial Resistance in Urban Waterways",
    abstract: "Characterizes seasonal shifts in antimicrobial resistance gene markers across sampled municipal drainage basins using reproducible sequencing workflows.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2024,
    venue: "Applied Environmental Genomics",
    doi: "10.5555/aspras.2024.0006",
    keywords: ["metagenomics", "antimicrobial resistance", "water quality"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 6,
    authors: [
      { staffIndex: 6, name: "Chidinma Nwosu", position: 1, isCorresponding: true },
      { staffIndex: 7, name: "Tariq Hassan", position: 2 }
    ],
    areas: [
      { areaIndex: 10, primary: true },
      { areaIndex: 11 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2024-07-19T08:45:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000007",
    title: "Regional Grain Supply Volatility and Household Welfare Responses",
    abstract: "Uses panel household surveys and price series to quantify short-run food security adjustments during regional transport disruptions.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2023,
    venue: "Journal of Regional Economic Studies",
    doi: "10.5555/aspras.2023.0007",
    keywords: ["food security", "price volatility", "econometrics"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 8,
    authors: [
      { staffIndex: 8, name: "Elena Alvarez", position: 1, isCorresponding: true },
      { staffIndex: 9, name: "Olumide Balogun", position: 2 }
    ],
    areas: [{ areaIndex: 12, primary: true }],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2023-12-01T15:10:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000008",
    title: "Primary Health Clinic Accessibility and Municipal Budget Allocation",
    abstract: "Evaluates spatial equity in primary health clinic coverage across expanding peri-urban wards and examines budget allocation formulas.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2024,
    venue: "Public Policy and Governance Quarterly",
    doi: "10.5555/aspras.2024.0008",
    keywords: ["health equity", "municipal budgets", "public administration"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 10,
    authors: [
      { staffIndex: 10, name: "Halima Suleiman", position: 1, isCorresponding: true },
      { staffIndex: 11, name: "Rohan Patel", position: 2 },
      { staffIndex: 8, name: "Elena Alvarez", position: 3 }
    ],
    areas: [
      { areaIndex: 13, primary: true },
      { areaIndex: 12 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2024-11-11T16:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000009",
    title: "Foundations of Institutional Research Metadata Governance",
    abstract: "A reference monograph examining taxonomy curation, persistent author identifiers, and provenance tracking in university research repositories.",
    type: PublicationType.BOOK,
    year: 2022,
    venue: "Academic Press Consortium",
    url: "https://example.edu/publications/metadata-governance",
    keywords: ["metadata governance", "academic repositories", "taxonomy"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 3,
    authors: [
      { staffIndex: 3, name: "Kola Adeyemi", position: 1, isCorresponding: true },
      { staffIndex: 2, name: "Farida Bello", position: 2 }
    ],
    areas: [{ areaIndex: 5, primary: true }],
    review: { decision: ReviewDecision.VERIFIED, notes: "ISBN catalog entry verified.", reviewedAt: "2023-02-10T10:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000010",
    title: "Privacy-Preserving Telemetry in Multi-Institutional Health Analytics",
    abstract: "Chapter detailing aggregation safeguards and audit trails for sharing public health indicators across municipal and academic teams.",
    type: PublicationType.BOOK_CHAPTER,
    year: 2023,
    venue: "Handbook of Civic Data Engineering",
    doi: "10.5555/aspras.2023.0010",
    keywords: ["privacy", "health analytics", "governance"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 10,
    authors: [
      { staffIndex: 10, name: "Halima Suleiman", position: 1, isCorresponding: true },
      { staffIndex: 1, name: "Daniel Mensah", position: 2 },
      { name: "Nadia Benali", position: 3 }
    ],
    areas: [
      { areaIndex: 13, primary: true },
      { areaIndex: 2 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2023-10-08T12:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000011",
    title: "Automated Code Review Checklists for Research Software Sustainability",
    abstract: "Investigates lightweight static checks and reproducibility checklists that reduce maintenance defects in grant-funded research codebases.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2022,
    venue: "Workshop on Research Software Engineering",
    keywords: ["research software", "code quality", "reproducibility"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 0,
    authors: [
      { staffIndex: 0, name: "Amara Okafor", position: 1, isCorresponding: true },
      { name: "Samuel Lindqvist", position: 2 }
    ],
    areas: [{ areaIndex: 1, primary: true }],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2022-11-12T09:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000012",
    title: "Predictive Maintenance Scheduling for Campus Distribution Transformers",
    abstract: "Compares thermal imaging thresholds and load-history regression models to schedule preventive transformer inspections.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2023,
    venue: "Electric Power Reliability Journal",
    doi: "10.5555/aspras.2023.0012",
    keywords: ["transformers", "predictive maintenance", "power engineering"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 4,
    authors: [
      { staffIndex: 4, name: "Mei Lin", position: 1, isCorresponding: true },
      { name: "Victor Osei", position: 2 }
    ],
    areas: [
      { areaIndex: 8, primary: true },
      { areaIndex: 3 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2023-09-25T11:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000013",
    title: "Statistical Pipelines for Longitudinal Freshwater Microbiome Studies",
    abstract: "Evaluates compositional normalization strategies for multi-season amplicon datasets collected from freshwater lakes.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2022,
    venue: "Computational Ecology Letters",
    doi: "10.5555/aspras.2022.0013",
    keywords: ["microbiome", "compositional data", "bioinformatics"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 7,
    authors: [
      { staffIndex: 7, name: "Tariq Hassan", position: 1, isCorresponding: true },
      { staffIndex: 6, name: "Chidinma Nwosu", position: 2 }
    ],
    areas: [
      { areaIndex: 10, primary: true },
      { areaIndex: 3 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2022-12-03T10:30:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000014",
    title: "Transit Corridor Equity and Commute Reliability in Secondary Cities",
    abstract: "Assesses feeder-bus reliability metrics and walking-access thresholds in fast-growing municipal transit corridors.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2024,
    venue: "Annual Symposium on Urban Mobility and Policy",
    keywords: ["urban transit", "mobility equity", "civic planning"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 11,
    authors: [
      { staffIndex: 11, name: "Rohan Patel", position: 1, isCorresponding: true },
      { staffIndex: 10, name: "Halima Suleiman", position: 2 }
    ],
    areas: [{ areaIndex: 13, primary: true }],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2024-06-18T14:00:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000015",
    title: "Mobile Savings Adoption and Microenterprise Cash-Flow Stability",
    abstract: "Measures the effect of low-fee mobile savings accounts on working-capital resilience among small urban retailers.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2021,
    venue: "African Journal of Financial Inclusion",
    doi: "10.5555/aspras.2021.0015",
    keywords: ["financial inclusion", "microenterprise", "development economics"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 9,
    authors: [
      { staffIndex: 9, name: "Olumide Balogun", position: 1, isCorresponding: true },
      { staffIndex: 8, name: "Elena Alvarez", position: 2 }
    ],
    areas: [{ areaIndex: 12, primary: true }],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2021-11-30T09:45:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000016",
    title: "Open Dataset Technical Note: Multi-Year Campus Energy Load Profiles",
    abstract: "Documents anonymized 15-minute electricity consumption profiles across academic buildings to support reproducibility in energy modeling.",
    type: PublicationType.OTHER,
    year: 2025,
    venue: "University Institutional Data Archive",
    url: "https://example.edu/datasets/campus-energy-2025",
    keywords: ["open dataset", "energy load", "reproducibility"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 4,
    authors: [
      { staffIndex: 4, name: "Mei Lin", position: 1, isCorresponding: true },
      { staffIndex: 5, name: "Sadiq Ibrahim", position: 2 }
    ],
    areas: [
      { areaIndex: 8, primary: true },
      { areaIndex: 3 }
    ],
    review: { decision: ReviewDecision.VERIFIED, notes: "Archive link verified.", reviewedAt: "2025-02-14T11:20:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000017",
    title: "Cross-Lingual Query Expansion for University Expertise Directories",
    abstract: "Investigates bilingual synonym expansion and controlled vocabulary alignment to improve researcher discovery across interdisciplinary faculties.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2025,
    venue: "Conference on Digital Libraries and Discovery",
    doi: "10.5555/aspras.2025.0017",
    keywords: ["information retrieval", "expertise search", "controlled vocabulary"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 3,
    authors: [
      { staffIndex: 3, name: "Kola Adeyemi", position: 1, isCorresponding: true },
      { staffIndex: 0, name: "Amara Okafor", position: 2 },
      { staffIndex: 2, name: "Farida Bello", position: 3 }
    ],
    areas: [
      { areaIndex: 5, primary: true },
      { areaIndex: 0 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2025-04-02T10:15:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000018",
    title: "Evaluating Federated Model Updates for Clinical Microbiology Surveillance",
    abstract: "Explores privacy-preserving model aggregation across regional diagnostic laboratories studying resistance trends without centralizing raw records.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2025,
    venue: "Journal of Biomedical Informatics Systems",
    doi: "10.5555/aspras.2025.0018",
    keywords: ["federated learning", "microbiology", "clinical surveillance"],
    status: PublicationStatus.VERIFIED,
    submittedByIndex: 6,
    authors: [
      { staffIndex: 6, name: "Chidinma Nwosu", position: 1, isCorresponding: true },
      { staffIndex: 0, name: "Amara Okafor", position: 2 },
      { name: "Grace Osei-Tutu", position: 3 }
    ],
    areas: [
      { areaIndex: 10, primary: true },
      { areaIndex: 0 }
    ],
    review: { decision: ReviewDecision.VERIFIED, reviewedAt: "2025-05-09T16:40:00.000Z" }
  },
  {
    id: "70000000-0000-4000-8000-000000000019",
    title: "Adaptive Rate Limiting for Public Academic API Gateways",
    abstract: "Benchmarks token-bucket and sliding-window request throttling policies designed to keep public research catalogs available under bursty traffic.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2025,
    venue: "Symposium on Web Systems Engineering",
    keywords: ["api security", "rate limiting", "availability"],
    status: PublicationStatus.PENDING,
    submittedByIndex: 1,
    authors: [
      { staffIndex: 1, name: "Daniel Mensah", position: 1, isCorresponding: true },
      { staffIndex: 0, name: "Amara Okafor", position: 2 }
    ],
    areas: [
      { areaIndex: 2, primary: true },
      { areaIndex: 1, source: ClassificationSource.MODEL, isConfirmed: false }
    ]
  },
  {
    id: "70000000-0000-4000-8000-000000000020",
    title: "Co-Design of Field Data Entry Interfaces for Community Health Workers",
    abstract: "Reports participatory design sessions aimed at reducing transcription errors in offline-capable public health reporting forms.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2025,
    venue: "International Journal of Socio-Technical Design",
    doi: "10.5555/aspras.2025.0020",
    keywords: ["co-design", "health workers", "usability"],
    status: PublicationStatus.PENDING,
    submittedByIndex: 2,
    authors: [
      { staffIndex: 2, name: "Farida Bello", position: 1, isCorresponding: true },
      { staffIndex: 10, name: "Halima Suleiman", position: 2 }
    ],
    areas: [
      { areaIndex: 6, primary: true },
      { areaIndex: 13 }
    ]
  },
  {
    id: "70000000-0000-4000-8000-000000000021",
    title: "Edge Calibration Drift Compensation in Soil Moisture Sensor Arrays",
    abstract: "Proposes a low-overhead on-device temperature compensation routine for agricultural field sensor deployments.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2025,
    venue: "Workshop on Agricultural Sensing Hardware",
    keywords: ["soil sensors", "calibration", "embedded firmware"],
    status: PublicationStatus.PENDING,
    submittedByIndex: 5,
    authors: [
      { staffIndex: 5, name: "Sadiq Ibrahim", position: 1, isCorresponding: true },
      { name: "Tomasz Zielinski", position: 2 }
    ],
    areas: [
      { areaIndex: 9, primary: true },
      { areaIndex: 11, source: ClassificationSource.MODEL, isConfirmed: false }
    ]
  },
  {
    id: "70000000-0000-4000-8000-000000000022",
    title: "Municipal Flood Early-Warning Coordination and Open Data Standards",
    abstract: "Assesses interoperability gaps between meteorological alerts, watershed sensors, and municipal emergency operations centers.",
    type: PublicationType.JOURNAL_ARTICLE,
    year: 2025,
    venue: "Journal of Resilient Urban Governance",
    keywords: ["flood warning", "open data", "emergency management"],
    status: PublicationStatus.PENDING,
    submittedByIndex: 11,
    authors: [
      { staffIndex: 11, name: "Rohan Patel", position: 1, isCorresponding: true },
      { staffIndex: 7, name: "Tariq Hassan", position: 2 }
    ],
    areas: [
      { areaIndex: 13, primary: true },
      { areaIndex: 11 }
    ]
  },
  {
    id: "70000000-0000-4000-8000-000000000023",
    title: "Preliminary Notes on Cross-Border Digital Services Taxation",
    abstract: "Working paper summarizing early policy proposals and compliance challenges for cross-border digital platforms.",
    type: PublicationType.OTHER,
    year: 2024,
    venue: "Departmental Working Paper Series",
    keywords: ["tax policy", "digital trade"],
    status: PublicationStatus.REJECTED,
    submittedByIndex: 8,
    authors: [{ staffIndex: 8, name: "Elena Alvarez", position: 1, isCorresponding: true }],
    areas: [{ areaIndex: 12, primary: true }],
    review: {
      decision: ReviewDecision.REJECTED,
      notes: "Internal working paper without external peer-review verification.",
      reason: "Please resubmit once published in a peer-reviewed venue or official indexed proceedings with full bibliographic details.",
      reviewedAt: "2024-12-05T15:00:00.000Z"
    }
  },
  {
    id: "70000000-0000-4000-8000-000000000024",
    title: "Automated Cloud Cost Tagging for Departmental Teaching Labs",
    abstract: "Evaluates resource tagging policies for attributing short-lived cloud sandbox costs across undergraduate teaching modules.",
    type: PublicationType.CONFERENCE_PAPER,
    year: 2024,
    venue: "Regional Cloud Operations Forum",
    keywords: ["cloud governance", "cost attribution"],
    status: PublicationStatus.REJECTED,
    submittedByIndex: 3,
    authors: [
      { staffIndex: 3, name: "Kola Adeyemi", position: 1, isCorresponding: true },
      { staffIndex: 1, name: "Daniel Mensah", position: 2 }
    ],
    areas: [{ areaIndex: 7, primary: true }],
    review: {
      decision: ReviewDecision.REJECTED,
      reason: "Missing official proceedings URL or DOI; please attach verifiable publication metadata before resubmitting.",
      reviewedAt: "2024-12-12T11:15:00.000Z"
    }
  }
];

const STAFF_INTERESTS: Array<{ staffIndex: number; areaIndexes: number[] }> = [
  { staffIndex: 0, areaIndexes: [0, 1, 7] },
  { staffIndex: 1, areaIndexes: [2, 4, 7] },
  { staffIndex: 2, areaIndexes: [6, 5] },
  { staffIndex: 3, areaIndexes: [5, 3] },
  { staffIndex: 4, areaIndexes: [8, 3] },
  { staffIndex: 5, areaIndexes: [9, 4, 11] },
  { staffIndex: 6, areaIndexes: [10, 11] },
  { staffIndex: 7, areaIndexes: [10, 11, 3] },
  { staffIndex: 8, areaIndexes: [12, 3] },
  { staffIndex: 9, areaIndexes: [12] },
  { staffIndex: 10, areaIndexes: [13, 5] },
  { staffIndex: 11, areaIndexes: [13, 11] }
];

export interface SeedSummary {
  faculties: number;
  departments: number;
  users: number;
  academicStaff: number;
  qualifications: number;
  researchAreas: number;
  publications: number;
  publicationAuthors: number;
  publicationResearchAreas: number;
  staffResearchInterests: number;
  publicationReviews: number;
}

export async function seedDatabase(prisma: PrismaClient): Promise<SeedSummary> {
  assertSafeSeedEnvironment();

  return prisma.$transaction(async (tx) => {
    for (const faculty of FACULTIES) {
      await tx.faculty.upsert({
        where: { id: faculty.id },
        update: {
          code: faculty.code,
          name: faculty.name,
          description: faculty.description,
          isActive: true
        },
        create: {
          id: faculty.id,
          code: faculty.code,
          name: faculty.name,
          description: faculty.description,
          isActive: true
        }
      });
    }

    for (const department of DEPARTMENTS) {
      await tx.department.upsert({
        where: { id: department.id },
        update: {
          facultyId: department.facultyId,
          code: department.code,
          name: department.name,
          description: department.description,
          isActive: true
        },
        create: {
          id: department.id,
          facultyId: department.facultyId,
          code: department.code,
          name: department.name,
          description: department.description,
          isActive: true
        }
      });
    }

    await tx.user.upsert({
      where: { id: REVIEWER_ADMIN_USER.id },
      update: {
        email: normalizeEmail(REVIEWER_ADMIN_USER.email),
        role: REVIEWER_ADMIN_USER.role,
        status: REVIEWER_ADMIN_USER.status
      },
      create: {
        id: REVIEWER_ADMIN_USER.id,
        email: normalizeEmail(REVIEWER_ADMIN_USER.email),
        passwordHash: null,
        role: REVIEWER_ADMIN_USER.role,
        status: REVIEWER_ADMIN_USER.status
      }
    });

    for (const member of STAFF_RECORDS) {
      await tx.user.upsert({
        where: { id: member.userId },
        update: {
          email: normalizeEmail(member.email),
          role: Role.STAFF,
          status: member.status
        },
        create: {
          id: member.userId,
          email: normalizeEmail(member.email),
          passwordHash: null,
          role: Role.STAFF,
          status: member.status
        }
      });

      await tx.academicStaff.upsert({
        where: { id: member.staffId },
        update: {
          userId: member.userId,
          staffCode: member.staffCode,
          firstName: member.firstName,
          lastName: member.lastName,
          academicTitle: member.academicTitle,
          departmentId: member.departmentId,
          academicRank: member.academicRank,
          biography: member.biography,
          orcid: "orcid" in member ? member.orcid : null,
          publicEmail: member.publicEmail,
          isProfilePublic: member.isProfilePublic
        },
        create: {
          id: member.staffId,
          userId: member.userId,
          staffCode: member.staffCode,
          firstName: member.firstName,
          lastName: member.lastName,
          academicTitle: member.academicTitle,
          departmentId: member.departmentId,
          academicRank: member.academicRank,
          biography: member.biography,
          orcid: "orcid" in member ? member.orcid : null,
          publicEmail: member.publicEmail,
          isProfilePublic: member.isProfilePublic
        }
      });
    }

    for (const qual of QUALIFICATIONS) {
      const staff = STAFF_RECORDS[qual.staffIndex];
      await tx.qualification.upsert({
        where: { id: qual.id },
        update: {
          staffId: staff.staffId,
          degree: qual.degree,
          fieldOfStudy: qual.fieldOfStudy,
          institution: qual.institution,
          year: qual.year
        },
        create: {
          id: qual.id,
          staffId: staff.staffId,
          degree: qual.degree,
          fieldOfStudy: qual.fieldOfStudy,
          institution: qual.institution,
          year: qual.year
        }
      });
    }

    for (const area of RESEARCH_AREAS) {
      await tx.researchArea.upsert({
        where: { id: area.id },
        update: {
          slug: area.slug,
          name: area.name,
          description: area.description,
          aliases: [...area.aliases],
          isActive: true
        },
        create: {
          id: area.id,
          slug: area.slug,
          name: area.name,
          description: area.description,
          aliases: [...area.aliases],
          isActive: true
        }
      });
    }

    let authorCount = 0;
    let pubAreaCount = 0;
    let reviewCount = 0;

    for (let pubIdx = 0; pubIdx < PUBLICATIONS.length; pubIdx++) {
      const pub = PUBLICATIONS[pubIdx];
      const submitter = STAFF_RECORDS[pub.submittedByIndex];
      const normalizedDoi = pub.doi ? normalizeDoi(pub.doi) : null;
      const verifiedAt =
        pub.status === PublicationStatus.VERIFIED && pub.review
          ? new Date(pub.review.reviewedAt)
          : null;

      await tx.publication.upsert({
        where: { id: pub.id },
        update: {
          title: pub.title,
          abstract: pub.abstract,
          type: pub.type,
          year: pub.year,
          venue: pub.venue,
          doi: normalizedDoi,
          url: pub.url ?? null,
          keywords: pub.keywords,
          status: pub.status,
          verifiedAt,
          submittedById: submitter.staffId
        },
        create: {
          id: pub.id,
          title: pub.title,
          abstract: pub.abstract,
          type: pub.type,
          year: pub.year,
          venue: pub.venue,
          doi: normalizedDoi,
          url: pub.url ?? null,
          keywords: pub.keywords,
          status: pub.status,
          verifiedAt,
          submittedById: submitter.staffId
        }
      });

      for (const author of pub.authors) {
        const staffId = author.staffIndex !== undefined ? STAFF_RECORDS[author.staffIndex].staffId : null;
        const authorId = `80000000-0000-4000-8000-${String(pubIdx + 1).padStart(6, "0")}${String(author.position).padStart(6, "0")}`;
        await tx.publicationAuthor.upsert({
          where: { id: authorId },
          update: {
            publicationId: pub.id,
            staffId,
            name: author.name,
            position: author.position,
            isCorresponding: author.isCorresponding ?? false
          },
          create: {
            id: authorId,
            publicationId: pub.id,
            staffId,
            name: author.name,
            position: author.position,
            isCorresponding: author.isCorresponding ?? false
          }
        });
        authorCount++;
      }

      for (const entry of pub.areas) {
        const area = RESEARCH_AREAS[entry.areaIndex];
        await tx.publicationResearchArea.upsert({
          where: { publicationId_areaId: { publicationId: pub.id, areaId: area.id } },
          update: {
            primary: entry.primary ?? false,
            source: entry.source ?? ClassificationSource.MANUAL,
            isConfirmed: entry.isConfirmed ?? true
          },
          create: {
            publicationId: pub.id,
            areaId: area.id,
            primary: entry.primary ?? false,
            source: entry.source ?? ClassificationSource.MANUAL,
            isConfirmed: entry.isConfirmed ?? true
          }
        });
        pubAreaCount++;
      }

      if (pub.review) {
        const reviewId = `90000000-0000-4000-8000-${String(pubIdx + 1).padStart(12, "0")}`;
        await tx.publicationReview.upsert({
          where: { id: reviewId },
          update: {
            publicationId: pub.id,
            reviewerId: REVIEWER_ADMIN_USER.id,
            decision: pub.review.decision,
            notes: pub.review.notes ?? null,
            reason: pub.review.reason ?? null,
            reviewedAt: new Date(pub.review.reviewedAt)
          },
          create: {
            id: reviewId,
            publicationId: pub.id,
            reviewerId: REVIEWER_ADMIN_USER.id,
            decision: pub.review.decision,
            notes: pub.review.notes ?? null,
            reason: pub.review.reason ?? null,
            reviewedAt: new Date(pub.review.reviewedAt)
          }
        });
        reviewCount++;
      }
    }

    let interestCount = 0;
    for (const item of STAFF_INTERESTS) {
      const staff = STAFF_RECORDS[item.staffIndex];
      for (const areaIndex of item.areaIndexes) {
        const area = RESEARCH_AREAS[areaIndex];
        await tx.staffResearchInterest.upsert({
          where: { staffId_areaId: { staffId: staff.staffId, areaId: area.id } },
          update: {
            source: ClassificationSource.MANUAL,
            isConfirmed: true
          },
          create: {
            staffId: staff.staffId,
            areaId: area.id,
            source: ClassificationSource.MANUAL,
            isConfirmed: true
          }
        });
        interestCount++;
      }
    }

    // Comprehensive academic staff profile seed enrichment (specializations, teaching, courses, experience, achievements)
    const staffProfileEnrichments = [
      {
        staffIndex: 0,
        specializations: ["Software Architecture", "Distributed Systems", "Interpretable Machine Learning"],
        teachingInterests: ["Software Engineering Principles", "Distributed Computing"],
        officeLocation: "Computing Building, Room 312"
      },
      {
        staffIndex: 1,
        specializations: ["Applied Cryptography", "Network Security", "Cloud Security"],
        teachingInterests: ["Computer Network Security", "Cryptography Fundamentals"],
        officeLocation: "Computing Building, Room 218"
      },
      {
        staffIndex: 2,
        specializations: ["Human-Computer Interaction", "Accessible Digital Services"],
        teachingInterests: ["Interaction Design", "Usability Engineering"],
        officeLocation: "Informatics Wing, Room 104"
      },
      {
        staffIndex: 4,
        specializations: ["Power Systems Engineering", "Microgrid Control", "Solar Energy Integration"],
        teachingInterests: ["Power Systems Analysis", "Renewable Energy Engineering"],
        officeLocation: "Engineering Complex, Room 405"
      },
      {
        staffIndex: 6,
        specializations: ["Microbial Ecology", "Computational Genomics"],
        teachingInterests: ["Molecular Microbiology", "Bioinformatics Methods"],
        officeLocation: "Life Sciences Building, Room 210"
      },
      {
        staffIndex: 10,
        specializations: ["Public Health Governance", "Municipal Policy Analysis"],
        teachingInterests: ["Public Policy Analysis", "Health Systems Administration"],
        officeLocation: "Social Sciences Block, Room 302"
      }
    ];

    for (const entry of staffProfileEnrichments) {
      const target = STAFF_RECORDS[entry.staffIndex];
      await tx.academicStaff.update({
        where: { id: target.staffId },
        data: {
          specializations: entry.specializations,
          teachingInterests: entry.teachingInterests,
          officeLocation: entry.officeLocation
        }
      });
    }

    const seedCourses = [
      { id: "a1000000-0000-4000-8000-000000000001", staffIndex: 0, code: "CSC 301", title: "Software Engineering Principles", level: "Undergraduate", description: "Requirements modeling, architecture, and verification." },
      { id: "a1000000-0000-4000-8000-000000000002", staffIndex: 1, code: "CSC 412", title: "Computer Network Security", level: "Undergraduate", description: "Protocol security, cryptography, and intrusion detection." },
      { id: "a1000000-0000-4000-8000-000000000003", staffIndex: 2, code: "IFS 305", title: "Human-Computer Interaction", level: "Undergraduate", description: "Accessible interface design and empirical usability evaluation." },
      { id: "a1000000-0000-4000-8000-000000000004", staffIndex: 4, code: "EEE 502", title: "Renewable Energy Microgrids", level: "Postgraduate", description: "Distributed energy resources and campus microgrid dispatch." }
    ];
    for (const course of seedCourses) {
      const staffId = STAFF_RECORDS[course.staffIndex].staffId;
      await tx.courseTaught.upsert({
        where: { id: course.id },
        update: { staffId, code: course.code, title: course.title, level: course.level, description: course.description },
        create: { id: course.id, staffId, code: course.code, title: course.title, level: course.level, description: course.description }
      });
    }

    const seedExperiences = [
      { id: "a2000000-0000-4000-8000-000000000001", staffIndex: 0, role: "Professor of Computer Science", institution: "University of Example", category: ExperienceCategory.ACADEMIC, startYear: 2020, endYear: null, isCurrent: true, description: "Leads graduate teaching and distributed systems curriculum." },
      { id: "a2000000-0000-4000-8000-000000000002", staffIndex: 0, role: "Postdoctoral Research Fellow", institution: "Northbridge Institute of Technology", category: ExperienceCategory.ACADEMIC, startYear: 2014, endYear: 2017, isCurrent: false, description: "Fault-tolerant cluster architecture research." },
      { id: "a2000000-0000-4000-8000-000000000003", staffIndex: 1, role: "Senior Security Systems Engineer", institution: "Harborview Computing Labs", category: ExperienceCategory.PROFESSIONAL, startYear: 2015, endYear: 2018, isCurrent: false, description: "Designed enterprise network segmentation and cryptographic key workflows." }
    ];
    for (const exp of seedExperiences) {
      const staffId = STAFF_RECORDS[exp.staffIndex].staffId;
      await tx.staffExperience.upsert({
        where: { id: exp.id },
        update: { staffId, role: exp.role, institution: exp.institution, category: exp.category, startYear: exp.startYear, endYear: exp.endYear, isCurrent: exp.isCurrent, description: exp.description },
        create: { id: exp.id, staffId, role: exp.role, institution: exp.institution, category: exp.category, startYear: exp.startYear, endYear: exp.endYear, isCurrent: exp.isCurrent, description: exp.description }
      });
    }

    const seedAchievements = [
      { id: "a3000000-0000-4000-8000-000000000001", staffIndex: 0, title: "Faculty Teaching Excellence Award", issuer: "Faculty of Computing and Informatics", category: AchievementCategory.AWARD, year: 2023, description: "Recognized for undergraduate software engineering mentorship." },
      { id: "a3000000-0000-4000-8000-000000000002", staffIndex: 4, title: "Chartered Electrical Engineer", issuer: "National Engineering Council", category: AchievementCategory.CERTIFICATION, year: 2018, description: null }
    ];
    for (const ach of seedAchievements) {
      const staffId = STAFF_RECORDS[ach.staffIndex].staffId;
      await tx.staffAchievement.upsert({
        where: { id: ach.id },
        update: { staffId, title: ach.title, issuer: ach.issuer, category: ach.category, year: ach.year, description: ach.description },
        create: { id: ach.id, staffId, title: ach.title, issuer: ach.issuer, category: ach.category, year: ach.year, description: ach.description }
      });
    }

    return {
      faculties: FACULTIES.length,
      departments: DEPARTMENTS.length,
      users: STAFF_RECORDS.length + 1,
      academicStaff: STAFF_RECORDS.length,
      qualifications: QUALIFICATIONS.length,
      researchAreas: RESEARCH_AREAS.length,
      publications: PUBLICATIONS.length,
      publicationAuthors: authorCount,
      publicationResearchAreas: pubAreaCount,
      staffResearchInterests: interestCount,
      publicationReviews: reviewCount
    };
  });
}

async function main() {
  const prisma = new PrismaClient();
  try {
    const summary = await seedDatabase(prisma);
    console.log("ASPRAS development seed completed:", JSON.stringify(summary));
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error("ASPRAS seed failed:", error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
