-- Drop tables if resetting
DROP TABLE IF EXISTS applications CASCADE;
DROP TABLE IF EXISTS jobs CASCADE;
DROP TABLE IF EXISTS companies CASCADE;
DROP TABLE IF EXISTS students CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- 1. Users Table (Core Auth & Roles)
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('student', 'recruiter', 'admin')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Students Profile Table
CREATE TABLE students (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    roll_number VARCHAR(50) UNIQUE,
    department VARCHAR(50) NOT NULL,
    cgpa NUMERIC(3, 2) NOT NULL,
    placement_status VARCHAR(20) DEFAULT 'unplaced' CHECK (placement_status IN ('placed', 'unplaced')),
    resume_url TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Companies Table
CREATE TABLE companies (
    id SERIAL PRIMARY KEY,
    user_id INT REFERENCES users(id) ON DELETE CASCADE,
    company_name VARCHAR(150) NOT NULL,
    industry VARCHAR(100),
    website VARCHAR(200),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Jobs Table
CREATE TABLE jobs (
    id SERIAL PRIMARY KEY,
    company_id INT REFERENCES companies(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    description TEXT,
    eligibility_cgpa NUMERIC(3, 2) DEFAULT 0.00,
    ctc_lpa NUMERIC(4, 2) NOT NULL,
    deadline DATE NOT NULL,
    status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'closed')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. Applications Table
CREATE TABLE applications (
    id SERIAL PRIMARY KEY,
    job_id INT REFERENCES jobs(id) ON DELETE CASCADE,
    student_id INT REFERENCES students(id) ON DELETE CASCADE,
    status VARCHAR(30) DEFAULT 'applied' CHECK (status IN ('applied', 'shortlisted', 'interview', 'placed', 'rejected')),
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_job_student UNIQUE (job_id, student_id)
);

-- Indexes for fast query lookups
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_jobs_status ON jobs(status);
CREATE INDEX idx_students_dept ON students(department);
CREATE INDEX idx_applications_job ON applications(job_id);

-- -------------------------------------------------------------
-- Mock Seed Data
-- -------------------------------------------------------------

-- Admin Account (Default password: Admin@123)
INSERT INTO users (name, email, password_hash, role)
VALUES ('Placement Officer', 'admin@placement.edu', '$2b$10$ep5z2dE1uV0T06/jDfxZmeE8Uj3a/o939w4m9dZlQvL30Qx4cvyYq', 'admin');

-- Recruiters
INSERT INTO users (name, email, password_hash, role)
VALUES 
('TCS Campus Lead', 'campus@tcs.com', '$2b$10$ep5z2dE1uV0T06/jDfxZmeE8Uj3a/o939w4m9dZlQvL30Qx4cvyYq', 'recruiter'),
('Infosys Talent Team', 'talent@infosys.com', '$2b$10$ep5z2dE1uV0T06/jDfxZmeE8Uj3a/o939w4m9dZlQvL30Qx4cvyYq', 'recruiter');

INSERT INTO companies (user_id, company_name, industry, website)
VALUES 
(2, 'TCS', 'Information Technology', 'https://www.tcs.com'),
(3, 'Infosys', 'Information Technology', 'https://www.infosys.com');

-- Jobs
INSERT INTO jobs (company_id, title, description, eligibility_cgpa, ctc_lpa, deadline, status)
VALUES 
(1, 'Software Engineer', 'Core engineering role in cloud and full-stack development', 7.00, 7.50, CURRENT_DATE + INTERVAL '2 days', 'active'),
(2, 'Data Analyst', 'Role focusing on analytics, reporting, and SQL databases', 6.50, 8.20, CURRENT_DATE + INTERVAL '5 days', 'active');