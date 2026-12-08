const API_BASE = '/api';

let currentUser = null;
let authToken = localStorage.getItem('token') || null;

window.addEventListener('DOMContentLoaded', () => {
  const storedUser = localStorage.getItem('user');
  if (storedUser && authToken) {
    try {
      currentUser = JSON.parse(storedUser);
      renderDashboard();
    } catch (e) {
      localStorage.clear();
    }
  }
});

function switchAuthTab(tab) {
  const loginTab = document.getElementById('tab-login');
  const regTab = document.getElementById('tab-register');
  const loginForm = document.getElementById('login-form');
  const regForm = document.getElementById('register-form');

  if (tab === 'login') {
    loginTab.classList.add('active');
    regTab.classList.remove('active');
    loginForm.classList.remove('hidden');
    regForm.classList.add('hidden');
  } else {
    regTab.classList.add('active');
    loginTab.classList.remove('active');
    regForm.classList.remove('hidden');
    loginForm.classList.add('hidden');
  }
  hideAlert();
}

function showAlert(message, type = 'error') {
  const alert = document.getElementById('auth-alert');
  if (alert) {
    alert.textContent = message;
    alert.className = `alert alert-${type}`;
    alert.classList.remove('hidden');
  }
}

function hideAlert() {
  const alert = document.getElementById('auth-alert');
  if (alert) alert.classList.add('hidden');
}

async function handleLogin(e) {
  e.preventDefault();
  hideAlert();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value.trim();

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();

    if (!res.ok) throw new Error(data.error || 'Login failed');

    authToken = data.token;
    currentUser = data.user;
    localStorage.setItem('token', authToken);
    localStorage.setItem('user', JSON.stringify(currentUser));

    renderDashboard();
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

async function handleRegister(e) {
  e.preventDefault();
  hideAlert();
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value.trim();
  const cgpa = parseFloat(document.getElementById('reg-cgpa').value);
  const department = document.getElementById('reg-dept').value;

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name,
        email,
        password,
        role: 'student',
        extraData: { cgpa, department },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');

    showAlert('Registration successful! Please sign in.', 'success');
    switchAuthTab('login');
  } catch (err) {
    showAlert(err.message, 'error');
  }
}

function renderDashboard() {
  const authSection = document.getElementById('auth-section');
  const logoutBtn = document.getElementById('logout-btn');
  const badge = document.getElementById('user-badge');

  if (authSection) authSection.classList.add('hidden');
  if (logoutBtn) logoutBtn.classList.remove('hidden');

  if (badge && currentUser) {
    badge.textContent = `${currentUser.name} (${currentUser.role})`;
    badge.className = `badge badge-${currentUser.role === 'admin' ? 'placed' : 'applied'}`;
    badge.classList.remove('hidden');
  }

  if (currentUser && currentUser.role === 'admin') {
    document.getElementById('admin-view').classList.remove('hidden');
    document.getElementById('student-view').classList.add('hidden');
    loadAdminStats();
    loadAdminApplications();
  } else {
    document.getElementById('student-view').classList.remove('hidden');
    document.getElementById('admin-view').classList.add('hidden');
    loadJobs();
    loadStudentApplications();
  }
}

function logout() {
  localStorage.clear();
  authToken = null;
  currentUser = null;
  window.location.reload();
}

async function loadAdminStats() {
  try {
    const res = await fetch(`${API_BASE}/admin/stats`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const { data } = await res.json();
    document.getElementById('stat-total-students').textContent = data.totalStudents;
    document.getElementById('stat-placed-students').textContent = data.placedStudents;
    document.getElementById('stat-active-jobs').textContent = data.activeJobs;
    document.getElementById('stat-avg-ctc').textContent = data.avgCtc;
  } catch (err) {
    console.error('Stats error:', err);
  }
}

async function loadAdminApplications() {
  const tbody = document.getElementById('admin-applications-tbody');
  try {
    const res = await fetch(`${API_BASE}/admin/applications`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const { data } = await res.json();

    if (!data.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center">No applications yet.</td></tr>';
      return;
    }

    tbody.innerHTML = data.map(app => `
      <tr>
        <td><strong>${app.student_name}</strong><br><small>${app.student_email}</small></td>
        <td>${app.department}<br><small>CGPA: ${app.cgpa}</small></td>
        <td>${app.job_title}</td>
        <td>${app.company_name}</td>
        <td><span class="badge badge-${app.application_status}">${app.application_status}</span></td>
        <td>
          <select onchange="updateStatus(${app.application_id}, this.value)" style="font-size:0.8rem; padding: 2px 4px;">
            <option value="" disabled selected>Update Status</option>
            <option value="shortlisted">Shortlist</option>
            <option value="interview">Interview</option>
            <option value="placed">Placed</option>
            <option value="rejected">Reject</option>
          </select>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center">Failed to load applications.</td></tr>';
  }
}

async function updateStatus(appId, newStatus) {
  try {
    const res = await fetch(`${API_BASE}/admin/applications/${appId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status: newStatus }),
    });
    if (!res.ok) throw new Error('Status update failed');
    loadAdminStats();
    loadAdminApplications();
  } catch (err) {
    alert(err.message);
  }
}

async function loadJobs() {
  const container = document.getElementById('jobs-container');
  try {
    const res = await fetch(`${API_BASE}/jobs`);
    const { data } = await res.json();

    container.innerHTML = data.map(job => `
      <div class="job-card">
        <div>
          <span class="job-company">${job.company_name} • ${job.industry}</span>
          <h4 class="job-title">${job.title}</h4>
          <p style="font-size:0.85rem; color:#475569; margin-bottom:1rem;">${job.description}</p>
          <div class="job-meta">
            <span class="job-pill">${job.ctc_lpa} LPA</span>
            <span class="job-pill">Min CGPA: ${job.eligibility_cgpa}</span>
          </div>
        </div>
        <button class="btn btn-primary full-width" onclick="applyJob(${job.id})">Apply Now</button>
      </div>
    `).join('');
  } catch (err) {
    container.innerHTML = '<p>Failed to load openings.</p>';
  }
}

async function applyJob(jobId) {
  try {
    const res = await fetch(`${API_BASE}/students/apply`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ jobId }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Application failed');

    alert('Application submitted successfully!');
    loadStudentApplications();
  } catch (err) {
    alert(err.message);
  }
}

async function loadStudentApplications() {
  const tbody = document.getElementById('student-applications-tbody');
  try {
    const res = await fetch(`${API_BASE}/students/my-applications`, {
      headers: { Authorization: `Bearer ${authToken}` },
    });
    const { data } = await res.json();

    if (!data.length) {
      tbody.innerHTML = '<tr><td colspan="5" class="text-center">No applications submitted yet.</td></tr>';
      return;
    }

    tbody.innerHTML = data.map(app => `
      <tr>
        <td><strong>${app.company_name}</strong></td>
        <td>${app.title}</td>
        <td>${app.ctc_lpa} LPA</td>
        <td>${new Date(app.applied_at).toLocaleDateString()}</td>
        <td><span class="badge badge-${app.status}">${app.status}</span></td>
      </tr>
    `).join('');
  } catch (err) {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center">Failed to load applications.</td></tr>';
  }
}

window.switchAuthTab = switchAuthTab;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.logout = logout;
window.updateStatus = updateStatus;
window.applyJob = applyJob;
