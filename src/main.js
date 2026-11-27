import './style.css';
import { supabase } from './supabaseClient.js';

const $ = (id) => document.getElementById(id);
let students = [];
let courses = [];
let editingId = null;

const setMsg = (text) => { $('message').textContent = text; };

function clearForm() {
  $('student-form').reset();
  editingId = null;
  $('save-student').textContent = 'Save student';
}

async function loadCourses() {
  const { data, error } = await supabase.from('courses').select('*').order('course_name');
  if (error) { setMsg(error.message); return; }
  courses = data;
  $('course').innerHTML = '<option value="">Choose a course</option>' + courses.map(c =>
    `<option value="${c.course_id}">${c.course_code} - ${c.course_name}</option>`
  ).join('');
}

function render() {
  const term = $('search').value.trim().toLowerCase();
  const filtered = students.filter(s =>
    !term ||
    (s.student_no || '').toLowerCase().includes(term) ||
    (s.first_name || '').toLowerCase().includes(term) ||
    (s.last_name || '').toLowerCase().includes(term)
  );
  setMsg(`${filtered.length} student record(s) loaded.`);
  $('student-list').innerHTML = filtered.map(s => {
    const course = courses.find(c => String(c.course_id) === String(s.course_id));
    return `<li>
      ${s.student_no || 'No number'} | ${s.first_name || ''} ${s.last_name || ''} | Year ${s.year_level || ''} | ${s.email || ''} | ${course ? course.course_code + ' | ' + course.course_name : (s.course || '')}
      <br><button data-edit="${s.student_id}">Edit</button>
      <button data-del="${s.student_id}">Delete</button>
    </li>`;
  }).join('') || '<li>No students found.</li>';

  document.querySelectorAll('[data-edit]').forEach(btn => {
    btn.onclick = () => {
      const s = students.find(x => String(x.student_id) === btn.dataset.edit);
      editingId = s.student_id;
      $('student-no').value = s.student_no || '';
      $('first-name').value = s.first_name || '';
      $('last-name').value = s.last_name || '';
      $('year-level').value = s.year_level || '';
      $('student-email').value = s.email || '';
      $('course').value = s.course_id || '';
      $('save-student').textContent = 'Update student';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });

  document.querySelectorAll('[data-del]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Delete this student?')) return;
      const { error } = await supabase.from('students').delete().eq('student_id', btn.dataset.del);
      if (error) setMsg(error.message);
      else { setMsg('Student deleted.'); await loadStudents(); }
    };
  });
}

async function loadStudents() {
  const { data, error } = await supabase.from('students').select('*').order('last_name');
  if (error) { setMsg(error.message); return; }
  students = data;
  render();
}

async function syncSession() {
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  if (session) {
    $('login').hidden = true;
    $('app').hidden = false;
    $('user-email').textContent = session.user.email;
    $('auth-message').textContent = `Signed in as ${session.user.email}`;
    await loadCourses();
    students = [];
    render();
    setMsg('Click Refresh list to load students.');
  } else {
    $('login').hidden = false;
    $('app').hidden = true;
  }
}

$('sign-in').onclick = async () => {
  const { error } = await supabase.auth.signInWithPassword({
    email: $('email').value.trim(),
    password: $('password').value
  });
  if (error) $('auth-message').textContent = error.message;
  else await syncSession();
};

$('register').onclick = async () => {
  if ($('password').value.length < 6) {
    $('auth-message').textContent = 'Use at least 6 characters.';
    return;
  }
  const { data, error } = await supabase.auth.signUp({
    email: $('email').value.trim(),
    password: $('password').value,
    options: { emailRedirectTo: window.location.origin }
  });
  if (error) $('auth-message').textContent = error.message;
  else $('auth-message').textContent = data.session ? 'Account created. Signed in.' : 'Check email / Ask instructor for record access.';
  await syncSession();
};

$('sign-out').onclick = async () => {
  await supabase.auth.signOut();
  location.reload();
};

$('student-form').onsubmit = async (e) => {
  e.preventDefault();
  const courseId = Number($('course').value);
  const course = courses.find(c => c.course_id === courseId);
  const payload = {
    student_no: $('student-no').value.trim(),
    first_name: $('first-name').value.trim(),
    last_name: $('last-name').value.trim(),
    year_level: Number($('year-level').value),
    email: $('student-email').value.trim(),
    course: course ? course.course_code : '',
    course_id: courseId
  };
  let error;
  if (editingId) {
    ({ error } = await supabase.from('students').update(payload).eq('student_id', editingId));
  } else {
    ({ error } = await supabase.from('students').insert(payload));
  }
  if (error) setMsg(error.message);
  else { setMsg(editingId ? 'Student updated.' : 'Student saved.'); clearForm(); await loadStudents(); }
};

$('clear-form').onclick = clearForm;
$('search').oninput = render;
$('refresh-list').onclick = loadStudents;

$('count').onclick = async () => {
  const courseId = Number($('course').value);
  if (!courseId) { $('report').textContent = 'Choose a course first.'; return; }
  const { data, error } = await supabase.rpc('count_students_by_course', { p_course_id: courseId });
  if (error) $('report').textContent = error.message;
  else $('report').textContent = `Total students in this course: ${data}`;
};

syncSession();