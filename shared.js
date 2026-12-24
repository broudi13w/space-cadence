const preview = (location.protocol === 'file:' || location.pathname === '/preview' || location.pathname.endsWith('/shared.html'))
  ? createSchedulePreview()
  : null;
const browserSite = location.pathname === '/site';
const siteInvite = new URLSearchParams(location.hash.slice(1)).get('invite') || '';
let webApp;
let authData;
const byId = id => document.getElementById(id);
const detail = byId('feedback');
const picker = byId('pupils');
const booking = byId('booking');
const timeField = booking.elements.time;
const compactCabinet = matchMedia('(max-width: 720px)');
const monthFormat = new Intl.DateTimeFormat('ru', { month: 'long', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat('ru', { dateStyle: 'full' });
const lessonFormat = new Intl.DateTimeFormat('ru', { dateStyle: 'long', timeStyle: 'short' });
const ticketMonth = new Intl.DateTimeFormat('ru', { month: 'short' });
const timeFormat = new Intl.DateTimeFormat('ru', { timeStyle: 'short' });
const weekDayFormat = new Intl.DateTimeFormat('ru', { weekday: 'long', day: 'numeric', month: 'long' });
const weekRangeFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const chatTimeFormat = new Intl.DateTimeFormat('ru', { hour: '2-digit', minute: '2-digit' });
const chatDayFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long', year: 'numeric' });
const roles = { tutor: 'Ученик', student: 'Репетитор', parent: 'Ребёнок' };
const titles = { tutor: 'Кабинет репетитора', student: 'Кабинет ученика', parent: 'Кабинет родителя' };
const answers = { confirmed: 'Ученик будет', move: 'Запрошен перенос', absent: 'Не придём' };
const attendanceLabels = { present: 'Посетил', missed: 'Пропустил' };
const reviewLabels = { accepted: 'Принято', changes: 'На доработке' };
let pupilList = [];
let pupil = null;
let month = new Date();
let day = null;
let moveId = null;
let busy = false;
let botName = '';
let lastSchedule = '';
let reviewedInvite = '';
let profile = null;
let section = 'schedule';
let siteCanTutor = false;
let reviewedSiteCode = '';
let packageRevision = 0;
let weeklyOffset = 0;
let dayAgendaEntries = [];
let activityRecord = null;
let activityBadgeRequest = 0;
let scheduleRefreshPending = false;
let scheduleRequest = 0;
let weekRequest = 0;
let renderedWeek = '';
let calendarLoadRequest = 0;
let bookedDays = new Set();
const cabinetSections = { directory: loadDirectory, schedule: loadSchedule, overview: loadOverview, assignments: loadAssignments, package: loadLessonPackage, chat: loadChat };
let conversation = null;
const chatDrafts = new Map();
let homeworkDraft = null;

function message(text) {
  detail.textContent = text;
}

function initials(name, fallback) {
  return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || '').join('').toLocaleUpperCase('ru') || fallback;
}

function showPhoto(id, photo) {
  const image = byId(id);
  image.hidden = !photo;
  if (photo) image.src = photo;
  else image.removeAttribute('src');
}

function showOwner() {
  byId('owner-name').textContent = [profile.first_name, profile.last_name].filter(Boolean).join(' ');
  byId('owner').hidden = false;
  byId('edit-profile').hidden = false;
  byId('owner-initials').textContent = initials(byId('owner-name').textContent, 'У');
  byId('owner-initials').hidden = Boolean(profile.photo);
  showPhoto('avatar', profile.photo);
}

function openProfile(open) {
  if (open) {
    window.scrollTo(0, 0);
    markProfileSection('profile-editor');
  }
  byId('profile-editor').hidden = !open;
  byId('edit-profile').setAttribute('aria-expanded', String(open));
  byId('session-settings').hidden = !browserSite;
  byId('session-result').textContent = '';
  byId('recovery-settings').hidden = !browserSite;
  byId('recovery-settings').open = false;
  byId('recovery-code-form').reset();
  byId('profile-recovery-code').value = '';
  byId('recovery-code-result').hidden = true;
  if (!open) {
    byId('payment-settings').reset();
    byId('payment-settings').hidden = true;
    (compactCabinet.matches ? menuToggle : byId('edit-profile')).focus();
    return;
  }
  const fields = byId('profile-form').elements;
  fields.firstName.value = profile.first_name;
  fields.lastName.value = profile.last_name;
  fields.patronymic.value = profile.patronymic || '';
  fields.subject.value = profile.subject || '';
  refreshProfileCover();
  byId('profile-monogram').hidden = Boolean(profile.photo);
  fields.photo.value = '';
  byId('photo-feedback').textContent = '';
  showPhoto('profile-preview', profile.photo);
  (compactCabinet.matches ? menuToggle : byId('back-to-cabinet')).focus();
}

function refreshProfileCover() {
  const fields = byId('profile-form').elements;
  const first = fields.firstName.value.trim();
  const last = fields.lastName.value.trim();
  const fullName = [first, fields.patronymic.value.trim(), last].filter(Boolean).join(' ');
  byId('profile-name').textContent = fullName || 'Мой профиль';
  byId('profile-title').textContent = byId('profile-name').textContent;
  byId('profile-caption').textContent = byId('page-title').textContent;
  const subject = byId('profile-subject');
  subject.textContent = fields.subject.value.trim();
  subject.hidden = !subject.textContent || byId('subject-label').hidden;
  byId('profile-monogram').textContent = initials(first + ' ' + last, 'У');
  byId('profile-role').textContent = [byId('page-title').textContent, fields.subject.value.trim()].filter(Boolean).join(' · ');
}

byId('profile-form').addEventListener('input', refreshProfileCover);

function button(text, action, primary = false) {
  const control = document.createElement('button');
  control.type = 'button';
  control.textContent = text;
  control.classList.toggle('primary', primary);
  control.addEventListener('click', action);
  return control;
}

async function request(path, method = 'GET', body) {
  if (preview) return preview.request(path, method, body);
  const response = await fetch('/api/schedule' + path, {
    method,
    cache: 'no-store',
    headers: {
      ...(authData && { 'X-Telegram-Init-Data': authData }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    credentials: browserSite ? 'same-origin' : 'omit',
    body: body && JSON.stringify(body),
  });
  if (response.status === 401 && browserSite && !byId('sign-out').hidden &&
      !path.startsWith('/site/recovery/') && !path.startsWith('/site/sign-')) {
    document.body.hidden = true;
    location.replace('/site');
    throw new Error('Войдите заново.');
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    const failure = new Error(typeof error.detail === 'string' ? error.detail : 'Не удалось сохранить или загрузить данные.');
    failure.status = response.status;
    throw failure;
  }
  return response.json();
}

async function run(action, success = '') {
  if (busy) return;
  busy = true;
  byId('workspace').setAttribute('aria-busy', 'true');
  message('');
  try {
    await action();
    if (success) message(success);
  } catch (error) {
    message(error.message || 'Проверь соединение и попробуй снова.');
  } finally {
    busy = false;
    byId('workspace').removeAttribute('aria-busy');
  }
}

async function loadPupils(preferredId = pupil?.id) {
  pupilList = await request('/pupils');
  picker.replaceChildren(...pupilList.map(entry => {
    const option = document.createElement('option');
    option.value = entry.id;
    option.textContent = roles[entry.role] + ' · ' + (entry.role === 'student' ? entry.tutor_name : entry.student_name);
    return option;
  }));
  const students = pupilList.filter(entry => entry.role === 'tutor');
  const chooser = byId('students');
  if (chooser.hidden && students.length) chooser.open = !compactCabinet.matches;
  chooser.hidden = !students.length;
  byId('show-students').hidden = chooser.hidden;
  byId('pilot').hidden = !preview || chooser.hidden;
  byId('student-search').hidden = students.length < 8;
  if (students.length < 8) byId('student-query').value = '';
  byId('student-rows').replaceChildren(...students.map(entry => {
    const row = button(entry.student_name, () => {
      if (busy) return;
      if (compactCabinet.matches) {
        chooser.open = false;
        byId('choose-student').focus();
      }
      run(() => selectPupil(entry));
    });
    row.className = 'student-row';
    row.dataset.pupilId = entry.id;
    row.dataset.searchName = normalizeStudentName(entry.student_name);
    const avatar = document.createElement(entry.student_photo ? 'img' : 'span');
    if (entry.student_photo) {
      avatar.src = entry.student_photo;
      avatar.alt = '';
    } else {
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = initials(entry.student_name, 'У');
    }
    row.prepend(avatar);
    return row;
  }));
  filterStudents();
  const selected = pupilList.find(entry => entry.id === preferredId) ?? pupilList[0];
  if (selected) picker.value = selected.id;
  await selectPupil(selected);
}

function normalizeStudentName(name) {
  return name.toLocaleLowerCase('ru').replaceAll('ё', 'е').trim();
}

function filterStudents() {
  const words = normalizeStudentName(byId('student-query').value).split(/\s+/).filter(Boolean);
  const roster = byId('student-rows');
  let visible = 0;
  for (const row of roster.children) {
    row.hidden = !words.every(word => row.dataset.searchName.includes(word));
    if (!row.hidden) visible++;
  }
  byId('students-not-found').hidden = visible > 0 || !words.length;
  roster.hidden = visible === 0;
  roster.scrollTop = 0;
  if (!words.length) revealSelectedStudent();
}

async function selectPupil(selected, destination = section) {
  pupil = selected;
  byId('chat-directory').hidden = pupil?.role !== 'tutor';
  const canChat = Boolean(pupil && pupil.role !== 'parent');
  byId('show-chat').hidden = !canChat;
  if (conversation?.key !== chatKey()) {
    conversation = null;
    byId('chat-messages').replaceChildren();
    byId('chat-text').value = '';
    closeChatHomework();
  }
  if (pupil) picker.value = pupil.id;
  const singleFamily = pupil && pupil.role !== 'tutor' && pupilList.length === 1;
  byId('pupil-picker').hidden = Boolean(singleFamily) || !pupilList.some(entry => entry.role !== 'tutor');
  byId('current-person').hidden = !singleFamily;
  byId('current-person').textContent = singleFamily ? (pupil.role === 'student' ? pupil.tutor_name : pupil.student_name) : '';
  byId('page-title').textContent = titles[pupil?.role] || (siteCanTutor ? titles.tutor : 'Общее расписание');
  document.title = byId('page-title').textContent + ' · Space Cadence';
  byId('people-title').textContent = pupil?.role === 'tutor' ? 'Ученики' : singleFamily ? roles[pupil.role] : 'Ученики и репетиторы';
  byId('current-student').textContent = pupil?.role === 'tutor' ? pupil.student_name : 'Выбрать ученика';
  byId('booking-student').textContent = pupil?.role === 'tutor' ? pupil.student_name : '';
  const roster = byId('student-rows');
  for (const row of roster.children) {
    row.setAttribute('aria-pressed', String(row.dataset.pupilId === String(pupil?.id)));
  }
  if (roster.querySelector('[aria-pressed="true"][hidden]')) {
    byId('student-query').value = '';
    filterStudents();
  }
  revealSelectedStudent();
  byId('empty').hidden = Boolean(pupil);
  byId('accept-box').open = !pupil || Boolean(byId('accept').elements.code.value);
  byId('cabinet-tabs').hidden = !pupil;
  byId('cabinet-content').hidden = !pupil;
  byId('invite-parent').hidden = Boolean(preview) || pupil?.role !== 'student';
  byId('share').hidden = true;
  byId('jump-to-booking').hidden = pupil?.role !== 'tutor';
  byId('schedule-identity').hidden = pupil?.role !== 'tutor';
  byId('schedule-learner').textContent = pupil?.role === 'tutor' ? pupil.student_name : '';
  showBooking(false);
  resetBooking();
  byId('lessons').replaceChildren();
  byId('past-lessons').replaceChildren();
  byId('latest-report').replaceChildren();
  byId('attendance-rows').replaceChildren();
  byId('history').open = false;
  const weekly = byId('weekly');
  weekly.hidden = pupil?.role !== 'tutor';
  weekly.open = false;
  weeklyOffset = 0;
  renderedWeek = '';
  byId('week-range').textContent = '';
  byId('week-lessons').replaceChildren();
  byId('assignment-list').replaceChildren();
  byId('assignment-form').reset();
  byId('assignment-form').hidden = pupil?.role !== 'tutor';
  lastSchedule = '';
  if (pupil) await openSection(destination);
}

function revealSelectedStudent() {
  const roster = byId('student-rows');
  const active = roster.querySelector('[aria-pressed="true"]');
  if (!byId('students').open || !active || active.hidden || roster.scrollHeight <= roster.clientHeight) return;
  const option = active.getBoundingClientRect();
  const list = roster.getBoundingClientRect();
  if (option.top < list.top) roster.scrollTop += option.top - list.top - 5;
  else if (option.bottom > list.bottom) roster.scrollTop += option.bottom - list.bottom + 5;
}

async function openSection(nextSection) {
  if (nextSection === 'directory' && byId('show-students').hidden) nextSection = 'schedule';
  if (nextSection !== 'directory') byId('student-cards').replaceChildren();
  if (nextSection === 'chat' && !chatKey()) nextSection = 'schedule';
  section = nextSection;
  for (const id of Object.keys(cabinetSections)) {
    sectionButton(id).setAttribute('aria-pressed', String(id === section));
    byId(id).hidden = id !== section;
  }
  await cabinetSections[section]();
}

function chatKey() {
  return pupil && pupil.role !== 'parent' ? pupil.role + ':' + pupil.id : null;
}

function chatMessageNode(room, item) {
  const row = document.createElement('li');
  row.className = 'chat-message';
  row.dataset.mine = String(item.mine);
  row.dataset.messageId = String(item.id);
  const date = new Date(item.sent_at * 1000);
  row.dataset.chatDate = chatDayFormat.format(date);
  const day = document.createElement('span');
  day.className = 'chat-day';
  day.textContent = row.dataset.chatDate;
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble';
  if (item.homework) {
    bubble.classList.add('chat-attachment');
    const label = document.createElement('span');
    label.className = 'chat-attachment-label';
    label.textContent = 'Домашняя работа';
    const title = document.createElement('strong');
    title.textContent = item.homework.title;
    const image = document.createElement('img');
    image.className = 'chat-work-photo';
    image.id = 'chat-work-photo-' + item.id;
    image.alt = 'Фото работы «' + item.homework.title + '»';
    image.hidden = true;
    const actions = document.createElement('div');
    actions.className = 'row chat-attachment-actions';
    actions.append(
      workPhotoControl(room.path + '/' + item.id + '/photo', image),
      button('Открыть задание', () => run(() => openPupilDestination(room.pupilId, 'assignments', item.homework.assignment_id))),
    );
    bubble.append(label, title, actions, image);
  } else {
    const body = document.createElement('p');
    body.textContent = item.text;
    bubble.append(body);
  }
  const time = document.createElement('time');
  time.dateTime = date.toISOString();
  time.textContent = chatTimeFormat.format(date);
  time.setAttribute('aria-label', (item.mine ? 'Ты, ' : '') + time.textContent);
  bubble.append(time);
  row.append(day, bubble);
  return row;
}

function addChatMessages(room, messages, position) {
  const log = byId('chat-log');
  const list = byId('chat-messages');
  const previousHeight = log.scrollHeight;
  const previousTop = log.scrollTop;
  const atEnd = log.scrollHeight - log.clientHeight - log.scrollTop < 50;
  let changed = false;
  for (const item of messages) {
    if (room.messages.has(item.id)) continue;
    room.messages.add(item.id);
    const following = [...list.children].find(node => Number(node.dataset.messageId) > item.id);
    list.insertBefore(chatMessageNode(room, item), following ?? null);
    changed = true;
  }
  if (changed) {
    let previous;
    for (const row of list.children) {
      const sameDay = row.dataset.chatDate === previous?.dataset.chatDate;
      row.firstElementChild.hidden = sameDay;
      row.classList.toggle('chat-continuation', sameDay && row.dataset.mine === previous.dataset.mine);
      previous = row;
    }
    if (position === 'start') log.scrollTop = previousTop + log.scrollHeight - previousHeight;
    else if (position === 'end' || atEnd) log.scrollTop = log.scrollHeight;
  }
  byId('chat-empty').hidden = room.messages.size > 0;
  byId('chat-older').hidden = !room.hasOlder;
}

async function loadChat() {
  const key = chatKey();
  if (!key) return;
  if (conversation?.key !== key) {
    conversation = {
      key, pupilId: pupil.id, path: '/pupils/' + pupil.id + '/messages', messages: new Set(),
      cursor: 0, loaded: false, pending: false, hasOlder: false,
    };
    byId('chat-messages').replaceChildren();
    byId('chat-text').value = chatDrafts.get(key)?.text ?? '';
    byId('chat-status').textContent = '';
    byId('chat-empty').hidden = true;
    byId('chat-older').hidden = true;
    updateChatComposer(conversation);
  }
  byId('chat-homework-toggle').hidden = pupil.role !== 'student';
  const peerName = pupil.role === 'tutor' ? pupil.student_name : pupil.tutor_name;
  byId('chat-peer').textContent = peerName;
  byId('chat-peer-initials').textContent = initials(peerName, 'У');
  await fetchMessages(conversation);
}

async function fetchMessages(room, older = false, background = false) {
  if (!room || room.pending) return;
  const oldest = byId('chat-messages').firstElementChild?.dataset.messageId;
  if (older && !oldest) return;
  room.pending = true;
  const latestPage = !older && !room.cursor;
  const query = older ? '?before=' + oldest : latestPage ? '' : '?after=' + room.cursor;
  try {
    const result = await request(room.path + query);
    if (conversation !== room || section !== 'chat') return;
    if (older || latestPage) room.hasOlder = result.has_more;
    if (!older) room.cursor = result.messages.at(-1)?.id ?? room.cursor;
    const position = older ? 'start' : !room.loaded ? 'end' : 'auto';
    room.loaded = true;
    addChatMessages(room, result.messages, position);
    if (older && !room.hasOlder && document.activeElement === byId('chat-older')) byId('chat-log').focus({ preventScroll: true });
    if (!background) byId('chat-status').textContent = '';
  } catch (error) {
    if (!background && conversation === room) {
      byId('chat-status').textContent = error instanceof TypeError ? 'Не удалось загрузить чат. Нажми «Обновить».' : error.message;
    }
  } finally {
    room.pending = false;
  }
}

function updateChatComposer(room) {
  const field = byId('chat-text');
  const sending = Boolean(room.sending);
  byId('chat-send').disabled = sending || !field.value.trim();
  field.readOnly = sending;
  byId('chat-form').setAttribute('aria-busy', String(sending));
}

byId('refresh-chat').onclick = () => fetchMessages(conversation);
byId('chat-older').onclick = () => fetchMessages(conversation, true);
byId('chat-text').addEventListener('input', event => {
  if (!conversation) return;
  chatDrafts.set(conversation.key, { text: event.target.value });
  updateChatComposer(conversation);
});
byId('chat-form').onsubmit = async event => {
  event.preventDefault();
  const room = conversation;
  const textBox = byId('chat-text');
  const text = textBox.value.trim();
  if (!room || room.sending || !text) return;
  const draft = chatDrafts.get(room.key);
  const requestId = draft?.text === text ? (draft.requestId ?? crypto.randomUUID()) : crypto.randomUUID();
  chatDrafts.set(room.key, { text, requestId });
  room.sending = true;
  updateChatComposer(room);
  byId('chat-status').textContent = 'Отправляем сообщение…';
  try {
    const item = await request(room.path, 'POST', { text, request_id: requestId });
    if (chatDrafts.get(room.key)?.requestId === requestId) chatDrafts.delete(room.key);
    if (conversation !== room) return;
    textBox.value = '';
    addChatMessages(room, [item], 'end');
    byId('chat-status').textContent = 'Сообщение отправлено.';
    if (section === 'chat') textBox.focus({ preventScroll: true });
  } catch (error) {
    if (conversation === room) {
      byId('chat-status').textContent = error instanceof TypeError ? 'Связь прервалась. Нажми «Отправить» ещё раз.' : error.message;
    }
  } finally {
    room.sending = false;
    if (conversation === room) updateChatComposer(room);
  }
};

function closeChatHomework(restoreFocus = false) {
  homeworkDraft = null;
  const form = byId('chat-homework');
  form.hidden = true;
  form.reset();
  form.removeAttribute('aria-busy');
  byId('chat-homework-toggle').disabled = false;
  byId('chat-homework-close').disabled = false;
  byId('chat-homework-toggle').setAttribute('aria-expanded', 'false');
  byId('chat-homework-status').textContent = '';
  byId('chat-photo-preview').removeAttribute('src');
  byId('chat-photo-preview').hidden = true;
  if (restoreFocus) byId('chat-homework-toggle').focus();
}

function updateHomeworkControls(draft) {
  const select = byId('chat-assignment');
  byId('chat-homework').setAttribute('aria-busy', String(draft.sending));
  byId('chat-homework-toggle').disabled = draft.sending;
  byId('chat-homework-close').disabled = draft.sending;
  select.disabled = draft.sending || !draft.assignments.size;
  byId('chat-photo').disabled = draft.sending || !draft.assignments.size;
  byId('chat-homework-send').disabled = draft.sending || !draft.photo || !select.value;
}

async function loadHomeworkChoices(draft, selected = '') {
  const assignments = await request('/pupils/' + draft.room.pupilId + '/assignments');
  if (homeworkDraft !== draft) return;
  draft.assignments = new Map(assignments.filter(item => item.review !== 'accepted').map(item => [String(item.id), item]));
  const select = byId('chat-assignment');
  select.replaceChildren(new Option('Выбери задание', ''), ...[...draft.assignments.values()].map(item => new Option(
    item.title + (item.review === 'changes' ? ' · на доработке' : item.submitted_at ? ' · можно заменить фото' : ''),
    String(item.id),
  )));
  if (draft.assignments.has(selected)) select.value = selected;
  updateHomeworkControls(draft);
}

byId('chat-homework-toggle').onclick = async () => {
  if (homeworkDraft) { closeChatHomework(true); return; }
  if (!conversation || pupil?.role !== 'student') return;
  const draft = { room: conversation, assignments: new Map(), photo: '', sending: false, key: null };
  homeworkDraft = draft;
  byId('chat-homework').hidden = false;
  byId('chat-homework-toggle').setAttribute('aria-expanded', 'true');
  byId('chat-assignment').replaceChildren();
  updateHomeworkControls(draft);
  try {
    byId('chat-homework-status').textContent = 'Загружаем задания…';
    await loadHomeworkChoices(draft);
    if (homeworkDraft !== draft) return;
    byId('chat-homework-status').textContent = draft.assignments.size ? '' : 'Сейчас нет заданий для сдачи.';
    if (draft.assignments.size) byId('chat-assignment').focus({ preventScroll: true });
  } catch {
    if (homeworkDraft === draft) byId('chat-homework-status').textContent = 'Не удалось загрузить задания. Закрой форму и попробуй снова.';
  }
};

byId('chat-homework-close').onclick = () => closeChatHomework(true);
byId('chat-homework').onkeydown = event => {
  if (event.key === 'Escape' && homeworkDraft && !homeworkDraft.sending) {
    event.preventDefault();
    closeChatHomework(true);
  }
};
byId('chat-assignment').onchange = () => {
  if (!homeworkDraft) return;
  homeworkDraft.key = null;
  updateHomeworkControls(homeworkDraft);
};
byId('chat-photo').onchange = async event => {
  const draft = homeworkDraft;
  const file = event.currentTarget.files[0];
  if (!draft) return;
  draft.photo = '';
  draft.key = null;
  const thumbnail = byId('chat-photo-preview');
  thumbnail.removeAttribute('src');
  thumbnail.hidden = true;
  updateHomeworkControls(draft);
  byId('chat-homework-status').textContent = file ? 'Готовим фото…' : '';
  if (!file) return;
  const stillCurrent = () => homeworkDraft === draft && byId('chat-photo').files[0] === file;
  try {
    const data = await prepareWorkPhoto(file);
    if (!stillCurrent()) return;
    draft.photo = data;
    thumbnail.src = data;
    thumbnail.hidden = false;
    byId('chat-homework-status').textContent = '';
    updateHomeworkControls(draft);
  } catch (error) {
    if (stillCurrent()) byId('chat-homework-status').textContent = error.message;
  }
};

byId('chat-homework').onsubmit = async event => {
  event.preventDefault();
  const draft = homeworkDraft;
  const selection = byId('chat-assignment').value;
  const assignment = draft?.assignments.get(selection);
  if (!draft || !assignment || !draft.photo || draft.sending) return;
  draft.sending = true;
  draft.key ??= crypto.randomUUID();
  updateHomeworkControls(draft);
  byId('chat-homework-status').textContent = 'Отправляем работу…';
  try {
    const item = await request('/assignments/' + assignment.id + '/chat-photo', 'POST', {
      photo: draft.photo, request_id: draft.key, expected_revision: assignment.revision,
    });
    if (conversation === draft.room) addChatMessages(draft.room, [item], 'end');
    if (homeworkDraft === draft) {
      closeChatHomework(section === 'chat');
      byId('chat-status').textContent = 'Работа отправлена в чат.';
    }
  } catch (error) {
    if (homeworkDraft !== draft) return;
    byId('chat-homework-status').textContent = error instanceof TypeError ? 'Связь прервалась. Попробуй отправить работу ещё раз.' : error.message;
    if (error.status === 409) {
      try { await loadHomeworkChoices(draft); } catch { /* Leave the draft for another attempt. */ }
    }
  } finally {
    draft.sending = false;
    if (homeworkDraft === draft) updateHomeworkControls(draft);
  }
};

async function loadOverview() {
  const content = byId('overview-content');
  content.hidden = true;
  const person = byId('overview-person');
  person.hidden = !byId('current-person').hidden;
  person.textContent = pupil.role === 'student' ? pupil.tutor_name : pupil.student_name;
  const selected = pupil;
  const [overview, priorities, attendance, reports] = await Promise.all([
    request('/pupils/' + pupil.id + '/overview'),
    pupil.role === 'tutor' ? request('/priorities') : null,
    pupil.role === 'tutor' ? request('/attendance-summary') : null,
    pupil.role === 'student' ? [] : request('/pupils/' + pupil.id + '/reports'),
  ]);
  if (selected !== pupil) return;
  const latest = byId('latest-report');
  latest.replaceChildren();
  if (reports.length) {
    const report = reports[0];
    const panel = lessonReport(report, report, false);
    panel.querySelector('summary').textContent = 'Последний итог · ' + lessonFormat.format(new Date(report.starts * 1000));
    latest.append(panel);
  }
  byId('attendance-summary').hidden = !attendance;
  byId('attendance-rows').replaceChildren(...(attendance || []).map(person => {
    const row = document.createElement('p');
    const name = document.createElement('strong');
    name.textContent = person.student_name;
    row.append(name);
    for (const text of ['Пришёл ' + person.present, 'Пропустил ' + person.missed,
      'Без отметки ' + (person.total - person.present - person.missed)]) {
      const count = document.createElement('span');
      count.textContent = text;
      row.append(count);
    }
    return row;
  }));
  byId('overview-next-time').textContent = overview.next_lesson
    ? lessonFormat.format(new Date(overview.next_lesson * 1000))
    : 'В расписании пока нет занятий';
  const moves = byId('overview-moves');
  moves.hidden = !overview.move_requests;
  moves.textContent = 'Запросы на перенос: ' + overview.move_requests;
  byId('overview-present').textContent = overview.present;
  byId('overview-missed').textContent = overview.missed;
  byId('overview-unmarked').textContent = overview.unmarked;
  byId('overview-unmarked-row').hidden = pupil.role !== 'tutor';
  byId('overview-unsubmitted').textContent = overview.awaiting_submission;
  byId('overview-unreviewed').textContent = overview.awaiting_review;
  byId('overview-returned').textContent = overview.returned;
  byId('overview-package-summary').textContent = overview.remaining === null
    ? 'Пакет пока не указан'
    : 'Осталось занятий: ' + overview.remaining;
  byId('overview-renewal').hidden = overview.remaining === null || overview.remaining > 1;
  showPriorities(priorities);
  content.hidden = false;
}

function showPriorities(priorities) {
  const group = byId('overview-priorities');
  group.hidden = !priorities?.entries.length;
  if (group.hidden) return;
  byId('priorities-count').textContent = priorities.total > priorities.entries.length
    ? 'Все ученики · показано ' + priorities.entries.length + ' из ' + priorities.total
    : 'Все ученики';
  byId('priority-list').replaceChildren(...priorities.entries.map(task => {
    const row = document.createElement('li');
    const open = button('', () => run(() => openPupilDestination(task.pupil_id, task.section, task.target_id)));
    open.className = 'priority-link';
    const name = document.createElement('strong');
    name.textContent = task.student_name;
    const reason = document.createElement('span');
    reason.textContent = task.section === 'schedule'
      ? 'Перенос · ' + lessonFormat.format(new Date(task.when * 1000))
      : 'Проверить · ' + task.title;
    open.append(name, reason);
    row.append(open);
    return row;
  }));
}

async function openPupilDestination(pupilId, destination, targetId) {
  if (!byId('profile-editor').hidden) openProfile(false);
  let selected = pupilList.find(entry => entry.id === pupilId);
  if (!selected) {
    await loadPupils();
    selected = pupilList.find(entry => entry.id === pupilId);
    if (!selected) throw new Error('Этот раздел сейчас недоступен.');
  }
  await selectPupil(selected, destination);
  const prefix = { schedule: 'lesson-', assignments: 'assignment-' }[destination];
  const target = prefix && targetId ? byId(prefix + targetId) : null;
  if (target?.closest('#history')) byId('history').open = true;
  (target ?? byId('show-' + destination)).focus();
}

function showActivityBadge(unread) {
  const badge = byId('activity-badge');
  badge.hidden = !unread;
  badge.textContent = unread > 99 ? '99+' : String(unread);
}

function showActivityPanel(open, returnFocus = true) {
  byId('activity').hidden = !open;
  byId('show-activity').setAttribute('aria-expanded', String(open));
  if (!open && returnFocus) byId('show-activity').focus();
}

function renderActivity(record) {
  const focusId = document.activeElement?.dataset.activityId;
  activityBadgeRequest++;
  activityRecord = record;
  showActivityBadge(record.unread);
  byId('mark-activity').hidden = !record.unread;
  const empty = document.createElement('li');
  empty.textContent = 'Пока нет уведомлений.';
  byId('activity-list').replaceChildren(...(record.entries.length ? record.entries.map(entry => {
    const row = document.createElement('li');
    const open = button(entry.message, () => run(async () => {
      await openPupilDestination(entry.pupil_id, entry.section, entry.target_id);
      showActivityPanel(false, false);
    }));
    open.className = 'activity-link';
    open.dataset.activityId = entry.id;
    const unread = entry.read_at === null;
    open.dataset.unread = String(unread);
    const context = document.createElement('span');
    const connection = pupilList.find(item => item.id === entry.pupil_id);
    const name = connection?.role === 'student' ? entry.tutor_name : entry.student_name;
    const when = lessonFormat.format(new Date(entry.visible_at * 1000));
    context.textContent = [unread ? 'Новое' : '', name, when].filter(Boolean).join(' · ');
    open.append(context);
    row.append(open);
    return row;
  }) : [empty]));
  if (focusId) {
    const restored = Array.from(byId('activity-list').querySelectorAll('button'))
      .find(control => control.dataset.activityId === focusId);
    (restored ?? byId('close-activity')).focus({ preventScroll: true });
  }
}

async function refreshActivityBadge() {
  if (document.hidden || busy || byId('show-activity').hidden) return;
  const panelOpen = !byId('activity').hidden;
  const pending = ++activityBadgeRequest;
  try {
    const activity = await request(panelOpen ? '/site/activity' : '/site/activity?summary=true');
    if (pending !== activityBadgeRequest || busy) return;
    if (panelOpen && !byId('activity').hidden) {
      if (JSON.stringify(activity.entries) !== JSON.stringify(activityRecord?.entries)) renderActivity(activity);
      else activityRecord = activity;
    }
    showActivityBadge(activity.unread);
  } catch {
    // The full notification panel shows request failures.
  }
}

function assignmentPath() {
  return '/pupils/' + pupil.id + '/assignments';
}

function workPhotoControl(path, image) {
  const view = button('Посмотреть фото', () => {
    if (!image.hidden) {
      image.hidden = true;
      view.textContent = 'Посмотреть фото';
      view.setAttribute('aria-expanded', 'false');
      return;
    }
    run(async () => {
      const work = await request(path);
      image.src = work.photo;
      image.hidden = false;
      view.textContent = 'Скрыть фото';
      view.setAttribute('aria-expanded', 'true');
    });
  });
  view.setAttribute('aria-expanded', 'false');
  view.setAttribute('aria-controls', image.id);
  return view;
}

function reviewForm(assignment) {
  const form = document.createElement('form');
  form.className = 'assignment-review';
  const label = document.createElement('label');
  label.textContent = 'Комментарий к проверке';
  const feedback = document.createElement('textarea');
  feedback.rows = 2;
  feedback.maxLength = 400;
  feedback.value = assignment.feedback;
  label.append(feedback);
  const actions = document.createElement('div');
  actions.className = 'row';
  for (const [status, caption] of [['accepted', 'Принять работу'], ['changes', 'Вернуть на доработку']]) {
    const control = button(caption, () => {
      const comment = feedback.value.trim();
      if (status === 'changes' && !comment) {
        message('Напиши ученику, что нужно исправить.');
        feedback.focus();
        return;
      }
      run(async () => {
        await request('/assignments/' + assignment.id + '/review', 'PUT', {
          status, feedback: comment, expected_revision: assignment.revision,
        });
        await loadAssignments();
        byId('assignment-' + assignment.id)?.focus();
      }, 'Проверка сохранена.');
    }, status === 'accepted');
    actions.append(control);
  }
  form.append(label, actions);
  form.onsubmit = event => event.preventDefault();
  return form;
}

function assignmentCard(assignment) {
  const card = document.createElement('li');
  card.className = 'card';
  card.id = 'assignment-' + assignment.id;
  card.tabIndex = -1;
  const heading = document.createElement('div');
  heading.className = 'row assignment-heading';
  const title = document.createElement('h3');
  title.textContent = assignment.title;
  const status = document.createElement('span');
  status.className = 'assignment-status';
  const submitted = assignment.submitted_at !== null;
  status.dataset.submitted = String(submitted);
  status.dataset.review = assignment.review ?? '';
  status.textContent = reviewLabels[assignment.review] ?? (submitted ? 'Сдано' : 'Не сдано');
  heading.append(title, status);
  card.append(heading);
  if (assignment.instructions) {
    const instructions = document.createElement('p');
    instructions.className = 'assignment-instructions';
    instructions.textContent = assignment.instructions;
    card.append(instructions);
  }
  if (assignment.feedback) {
    const feedback = document.createElement('p');
    feedback.className = 'assignment-feedback';
    const label = document.createElement('strong');
    label.textContent = 'Комментарий репетитора';
    feedback.append(label, '\n' + assignment.feedback);
    card.append(feedback);
  }
  if (pupil.role === 'parent') return card;

  const path = '/assignments/' + assignment.id + '/photo';
  if (submitted) {
    const image = document.createElement('img');
    image.className = 'work-photo';
    image.id = 'work-photo-' + assignment.id;
    image.alt = 'Фото работы: ' + assignment.title;
    image.hidden = true;
    card.append(workPhotoControl(path, image), image);
    if (pupil.role === 'tutor') card.append(reviewForm(assignment));
  }

  if (pupil.role === 'student' && assignment.review !== 'accepted') {
    const form = document.createElement('form');
    form.className = 'assignment-actions';
    const label = document.createElement('label');
    label.textContent = submitted ? 'Выбрать новое фото работы' : 'Выбрать фото работы';
    const photo = document.createElement('input');
    photo.type = 'file';
    photo.accept = 'image/png,image/jpeg,image/webp';
    photo.required = true;
    label.append(photo);
    const submit = document.createElement('button');
    submit.type = 'submit';
    submit.className = 'primary';
    submit.textContent = assignment.review === 'changes' ? 'Сдать исправление' : submitted ? 'Заменить фото' : 'Сдать работу';
    form.append(label, submit);
    form.onsubmit = event => {
      event.preventDefault();
      const file = photo.files[0];
      run(async () => {
        await request(path, 'PUT', { photo: await prepareWorkPhoto(file) });
        await loadAssignments();
        byId('assignment-' + assignment.id)?.focus();
      }, 'Работа сдана.');
    };
    card.append(form);
  }
  return card;
}

async function loadAssignments() {
  const entries = await request(assignmentPath());
  const empty = document.createElement('li');
  empty.textContent = 'Заданий пока нет.';
  byId('assignment-list').replaceChildren(...(entries.length ? entries.map(assignmentCard) : [empty]));
}

function packagePath() {
  return '/pupils/' + pupil.id + '/package';
}

function showLessonPackage(pack) {
  packageRevision = pack.revision;
  byId('package-empty').hidden = pack.paid !== null;
  byId('package-summary').hidden = pack.paid === null;
  byId('package-paid').textContent = pack.paid;
  byId('package-left').textContent = pack.remaining;
  byId('package-renewal').hidden = pack.paid === null || pack.remaining > 1 || pupil.role === 'tutor';
  byId('package-tutor').textContent = pupil.tutor_name;
  byId('package-payment-details').textContent = pack.details || 'Свяжись с репетитором для продления.';
  const form = byId('package-form');
  form.hidden = pupil.role !== 'tutor';
  form.elements.paid.value = pack.paid ?? '';
  form.elements.remaining.value = pack.remaining ?? '';
}

async function paymentPanel(host,person,pack,update) {
  const path = '/pupils/' + person.id + '/payments';
  host.replaceChildren();
  if (host.id === 'package-ledger') {
    const title = document.createElement('h3');
    title.textContent = 'История оплат';
    host.append(title);
  }
  const status = document.createElement('p');
  status.setAttribute('role','status');
  const list = document.createElement('ul');
  list.className = 'payments';
  const rubles = new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB'});
  async function refresh() {
    try {
      const rows = await request(path);
      list.replaceChildren();
      if (!rows.length) list.textContent = 'Записей пока нет';
      for (const row of rows) {
        const item = document.createElement('li');
        for (const value of [row.paid_on.split('-').reverse().join('.'), rubles.format(row.kopecks/100), '+' + row.lessons + ' зан.']) {
          const cell = document.createElement('span');
          cell.textContent = value;
          item.append(cell);
        }
        list.append(item);
      }
    } catch { list.textContent = 'Не удалось загрузить историю. Обновите раздел.'; }
  }
  if (person.role === 'tutor') {
    const form = document.createElement('form');
    form.className = 'payment-entry';
    form.innerHTML = '<label>Дата оплаты<input type="date" name="paid_on" required></label><label>Сумма, ₽<input inputmode="decimal" name="amount" required placeholder="3 000,00"></label><label>Занятий<input type="number" min="1" max="999" name="lessons" required></label><button class="primary">Записать оплату</button>';
    const fields = form.elements;
    const now = new Date();
    fields.paid_on.value = new Date(now - now.getTimezoneOffset()*60000).toISOString().slice(0,10);
    form.onsubmit = async event => {
      event.preventDefault();
      const submit = form.querySelector('button');
      if (submit.disabled) return;
      const amount = fields.amount.value.replace(/\s/g,'').replace(',','.');
      const kopecks = Math.round(Number(amount)*100);
      if (!/^\d{1,7}(\.\d{1,2})?$/.test(amount) || !kopecks) {
        status.textContent = 'Введите сумму от 0,01 до 9 999 999,99 ₽.'; return;
      }
      submit.disabled = true;
      status.textContent = 'Сохраняем…';
      try {
        pack = await request(path,'POST',{paid_on:fields.paid_on.value, kopecks, lessons:fields.lessons.valueAsNumber, revision:pack.revision});
        if (!form.isConnected || (host.id === 'package-ledger' && person !== pupil)) return;
        update(pack);
        fields.amount.value = fields.lessons.value = '';
        status.textContent = 'Оплата записана. Осталось занятий — ' + pack.remaining;
        await refresh();
      } catch(error) { status.textContent = error.message; }
      finally { submit.disabled = false; }
    };
    host.append(form);
  }
  host.append(status,list);
  await refresh();
}

async function loadLessonPackage() {
  byId('package-form').hidden = true;
  byId('package-summary').hidden = true;
  byId('package-empty').hidden = true;
  const ledger = byId('package-ledger');
  ledger.replaceChildren();
  ledger.hidden = pupil.role === 'student';
  const pack = await request(packagePath());
  showLessonPackage(pack);
  if (!ledger.hidden) await paymentPanel(ledger,pupil,pack,showLessonPackage);
}

function attendanceControls(lesson) {
  const actions = document.createElement('div');
  actions.className = 'row lesson-actions';
  const id = 'attendance-' + lesson.id + '-';
  for (const [status, caption] of Object.entries(attendanceLabels)) {
    const mark = button(caption, () => run(async () => {
      await request('/lessons/' + lesson.id + '/attendance', 'PUT', {
        status, expected_status: lesson.attendance ?? null, expected_start: lesson.starts,
      });
      await loadLessons();
      if (byId('weekly').open) await loadWeek();
      byId(id + status)?.focus();
    }, 'Посещаемость сохранена.'));
    mark.id = id + status;
    mark.setAttribute('aria-pressed', String(lesson.attendance === status));
    actions.append(mark);
  }
  return actions;
}

function lessonReport(lesson, report, editable) {
  const panel = document.createElement('details');
  panel.className = 'lesson-report';
  const title = document.createElement('summary');
  title.textContent = 'Итоги урока';
  panel.append(title);
  const attendance = document.createElement('p');
  attendance.textContent = 'Посещаемость · ' + attendanceLabels[lesson.attendance];
  panel.append(attendance);
  const form = document.createElement('form');
  const fields = { topic: 'Что прошли', practice: 'Что проверить', parent_note: 'Комментарий для родителя' };
  for (const [name, caption] of Object.entries(fields)) {
    if (!editable && !report[name]) continue;
    const label = document.createElement(editable ? 'label' : 'strong');
    label.textContent = caption;
    if (editable) {
      const input = document.createElement('textarea');
      input.rows = 2;
      input.name = name;
      input.maxLength = name === 'parent_note' ? 800 : 600;
      input.value = report?.[name] || '';
      label.append(input);
      form.append(label);
    } else {
      const value = document.createElement('p');
      value.textContent = report[name];
      panel.append(label, value);
    }
  }
  if (!editable) return panel;
  const save = document.createElement('button');
  save.textContent = 'Сохранить итог';
  save.className = 'primary';
  const result = document.createElement('p');
  result.setAttribute('role', 'status');
  form.append('Итоги увидят только репетитор и родитель.', document.createElement('br'), save, result);
  panel.append(form);
  form.oninput = () => { result.textContent = ''; };
  form.onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    if (!Object.values(values).some(value => value.trim())) {
      result.textContent = 'Заполни хотя бы одно поле.';
      return;
    }
    run(async () => {
      report = await request('/lessons/' + lesson.id + '/report', 'PUT', {
        ...values, revision: report?.revision || 0,
      });
      result.textContent = 'Итог сохранён.';
    });
  };
  return panel;
}

async function loadLessons(background = false) {
  const selected = pupil;
  const pending = ++scheduleRequest;
  const [entries, reports] = await Promise.all([
    request('/pupils/' + selected.id + '/lessons'),
    selected.role === 'student' ? [] : request('/pupils/' + selected.id + '/reports'),
  ]);
  const reportMap = new Map(reports.map(item => [item.lesson_id, item]));
  if (pending !== scheduleRequest || selected !== pupil || (background && (busy || section !== 'schedule'))) return;
  const now = Date.now();
  const snapshot = JSON.stringify(reports) + JSON.stringify(entries.map(lesson => [
    lesson, lesson.starts * 1000 <= now, lesson.starts * 1000 - 86400000 < now,
  ]));
  if (snapshot === lastSchedule) return;
  lastSchedule = snapshot;
  const list = byId('lessons');
  const historyList = byId('past-lessons');
  const editors = new Map();
  for (const editor of historyList.querySelectorAll('.lesson-report[open]')) {
    if (editor.querySelector('form')) editors.set(editor.dataset.lessonId, editor);
  }
  list.replaceChildren();
  historyList.replaceChildren();
  const upcoming = entries.filter(lesson => lesson.starts * 1000 > now);
  const history = entries.filter(lesson => lesson.starts * 1000 <= now).reverse();
  const next = upcoming.find(lesson => lesson.response !== 'absent');
  const guidanceLesson = next ?? upcoming[0];
  byId('history').hidden = !history.length;
  if (!upcoming.length) {
    const empty = document.createElement('li');
    empty.textContent = 'Предстоящих занятий пока нет.';
    list.append(empty);
  }
  for (const lesson of [...upcoming, ...history]) {
    const item = document.createElement('li');
    item.id = 'lesson-' + lesson.id;
    item.tabIndex = -1;
    const heading = document.createElement('div');
    heading.className = 'lesson-details';
    const date = document.createElement('time');
    const starts = new Date(lesson.starts * 1000);
    date.dateTime = starts.toISOString();
    date.textContent = lessonFormat.format(starts);
    const status = document.createElement('p');
    status.className = 'lesson-status';
    const isUpcoming = lesson.starts * 1000 > now;
    if (isUpcoming) status.dataset.response = lesson.response ?? 'scheduled';
    else if (lesson.attendance) status.dataset.attendance = lesson.attendance;
    status.textContent = isUpcoming ? (answers[lesson.response] || 'Занятие назначено')
      : (attendanceLabels[lesson.attendance] || (lesson.response === 'move' ? answers.move : 'Посещаемость пока без отметки'));
    if (lesson === next) {
      item.className = 'next-lesson';
      const label = document.createElement('span');
      label.className = 'next-label';
      label.textContent = 'Ближайшее занятие';
      const tile = document.createElement('div');
      tile.className = 'date-tile';
      tile.setAttribute('aria-hidden', 'true');
      const number = document.createElement('strong');
      number.textContent = starts.getDate();
      tile.append(number, ticketMonth.format(starts));
      item.append(tile);
      heading.append(label);
    }
    heading.append(date, status);
    item.append(heading);
    if (pupil.role === 'tutor' && !isUpcoming) item.append(attendanceControls(lesson));
    if (!isUpcoming && lesson.attendance && (pupil.role === 'tutor' || reportMap.has(lesson.id))) {
      const panel = editors.get(String(lesson.id)) || lessonReport(lesson, reportMap.get(lesson.id), pupil.role === 'tutor');
      panel.dataset.lessonId = String(lesson.id);
      panel.querySelector('p').textContent = 'Посещаемость · ' + attendanceLabels[lesson.attendance];
      item.append(panel);
    }
    if (pupil.role === 'parent' && isUpcoming) {
      const actions = document.createElement('div');
      actions.className = 'row lesson-actions';
      for (const [response, label] of Object.entries({ confirmed: 'Ученик будет', move: 'Попросить перенос', absent: 'Не придём' })) {
        const answer = button(label, () => run(async () => {
          await request('/lessons/' + lesson.id + '/response', 'PUT', { response, expected_start: lesson.starts });
          await loadLessons();
        }, 'Ответ сохранён.'), response === 'confirmed' && lesson === next);
        if (response === 'confirmed') answer.classList.add('lesson-confirm');
        answer.disabled = response === 'absent' && lesson.starts * 1000 - now < 86400000;
        answer.setAttribute('aria-pressed', String(response === lesson.response));
        if (response !== 'confirmed') answer.setAttribute('aria-describedby', 'parent-response-guidance');
        actions.append(answer);
      }
      item.append(actions);
      if (lesson === guidanceLesson) {
        const note = document.createElement('p');
        note.id = 'parent-response-guidance';
        note.className = 'lesson-note';
        note.textContent = 'Перенос лучше запросить за 12 часов. Сообщить об отсутствии можно за сутки или раньше.';
        item.append(note);
      }
    }
    if (pupil.role === 'tutor' && lesson.response === 'move' && !lesson.attendance) {
      item.append(button('Назначить новое время', () => {
        resetBooking();
        moveId = lesson.id;
        byId('booking-title').textContent = 'Выбрать новое время';
        byId('save-lesson').textContent = 'Сохранить новое время';
        byId('cancel-move').hidden = false;
        showBooking(true);
        byId('next').focus();
      }));
    }
    (isUpcoming ? list : historyList).append(item);
  }
}

async function loadSchedule(background = false) {
  await loadLessons(background);
  if (section !== 'schedule' || (background && busy)) return;
  if (byId('weekly').open && !byId('weekly').hidden) await loadWeek(background);
}

async function loadWeek(background = false) {
  const pending = ++weekRequest;
  const selected = pupil;
  const offset = weeklyOffset;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (start.getDay() + 6) % 7 + offset * 7);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const query = new URLSearchParams({ start: start.toISOString(), end: end.toISOString() });
  const entries = await request('/week?' + query);
  if (pending !== weekRequest || selected !== pupil || offset !== weeklyOffset
      || (background && (busy || section !== 'schedule' || !byId('weekly').open))) return;
  const list = byId('week-lessons');
  byId('current-week').setAttribute('aria-pressed', String(weeklyOffset === 0));
  byId('next-week').setAttribute('aria-pressed', String(weeklyOffset === 1));
  const now = Date.now();
  const signature = JSON.stringify([start.getTime(), entries, entries.filter(item => item.starts * 1000 <= now).length]);
  if (signature === renderedWeek) return;
  renderedWeek = signature;
  const focused = document.activeElement?.dataset.weekLesson;
  const lastDay = new Date(end);
  lastDay.setDate(lastDay.getDate() - 1);
  byId('week-range').textContent = weekRangeFormat.formatRange(start, lastDay);
  const days = new Map();
  for (const lesson of entries) {
    const when = new Date(lesson.starts * 1000);
    const label = weekDayFormat.format(when);
    if (!days.has(label)) {
      const dayGroup = document.createElement('li');
      const heading = document.createElement('h3');
      heading.textContent = label;
      const slots = document.createElement('ul');
      dayGroup.append(heading, slots);
      days.set(label, dayGroup);
    }
    const row = document.createElement('li');
    const open = button('', () => run(() => openPupilDestination(lesson.pupil_id, 'schedule', lesson.id)));
    open.className = 'week-lesson';
    open.dataset.weekLesson = String(lesson.id);
    const name = document.createElement('strong');
    name.textContent = lesson.student_name;
    const date = document.createElement('time');
    date.dateTime = when.toISOString();
    date.textContent = timeFormat.format(when);
    open.append(date, name);
    const past = when.getTime() <= now;
    if (past || lesson.response === 'move' || lesson.response === 'absent') {
      const status = document.createElement('span');
      status.className = 'week-status';
      status.textContent = past ? attendanceLabels[lesson.attendance] || 'Без отметки' : answers[lesson.response];
      open.append(status);
    }
    row.append(open);
    days.get(label).lastElementChild.append(row);
  }
  list.replaceChildren(...days.values());
  if (!entries.length) {
    const empty = document.createElement('li');
    empty.textContent = 'На этой неделе занятий нет.';
    list.append(empty);
  }
  if (focused) (list.querySelector('[data-week-lesson="' + focused + '"]')
    ?? byId(offset ? 'next-week' : 'current-week')).focus({ preventScroll: true });
}

function showBooking(open) {
  booking.hidden = !open;
  byId('jump-to-booking').setAttribute('aria-expanded', String(open));
  byId('schedule').classList.toggle('has-booking', open);
  if (open) {
    renderCalendar();
    refreshCalendarLoad();
  } else {
    calendarLoadRequest++;
    bookedDays.clear();
    byId('calendar-load-key').hidden = true;
  }
}

function closeBooking() {
  showBooking(false);
  resetBooking();
  byId('jump-to-booking').focus();
}

function resetBooking() {
  moveId = null;
  day = null;
  month = new Date();
  timeField.value = '';
  clearDayAgenda();
  byId('time-options').hidden = true;
  byId('booking-title').textContent = 'Назначить занятие';
  byId('save-lesson').textContent = 'Назначить занятие';
  byId('cancel-move').hidden = true;
  if (!booking.hidden) {
    renderCalendar();
    refreshCalendarLoad();
  }
}

function renderCalendar(focusDay = false) {
  const year = month.getFullYear();
  const number = month.getMonth();
  const first = new Date(year, number, 1);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  byId('month').textContent = monthFormat.format(first);
  byId('previous').disabled = first <= new Date(today.getFullYear(), today.getMonth(), 1);
  const calendar = byId('calendar');
  calendar.replaceChildren();
  for (const text of ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']) {
    const label = document.createElement('span');
    label.textContent = text;
    calendar.append(label);
  }
  for (let blank = 0; blank < (first.getDay() + 6) % 7; blank++) calendar.append(document.createElement('span'));
  for (let date = 1; date <= new Date(year, number + 1, 0).getDate(); date++) {
    const current = new Date(year, number, date);
    const control = button(date, () => {
      day = current;
      timeField.value = '';
      clearDayAgenda();
      renderCalendar(true);
      renderHours();
      refreshDayAgenda(current);
    });
    const selected = day?.getTime() === current.getTime();
    control.dataset.day = String(date);
    control.dataset.label = dayFormat.format(current);
    control.disabled = current < today;
    control.tabIndex = -1;
    if (current.getTime() === today.getTime()) control.setAttribute('aria-current', 'date');
    control.setAttribute('aria-pressed', String(selected));
    markCalendarDay(control);
    calendar.append(control);
    if (selected && focusDay) control.focus();
  }
  const entry = calendar.querySelector('[aria-pressed="true"]')
    ?? calendar.querySelector('[aria-current="date"]:not([disabled])')
    ?? calendar.querySelector('button:not([disabled])');
  if (entry) entry.tabIndex = 0;
}

function markCalendarDay(control) {
  const booked = !control.disabled && bookedDays.has(Number(control.dataset.day));
  control.classList.toggle('booked-day', booked);
  control.setAttribute('aria-label', control.dataset.label + (booked ? ', есть занятия' : ''));
}

async function refreshCalendarLoad() {
  const pending = ++calendarLoadRequest;
  const year = month.getFullYear();
  const number = month.getMonth();
  const start = new Date(year, number, 1);
  const end = new Date(year, number + 1, 1);
  const range = new URLSearchParams({ start: start.toISOString(), end: end.toISOString() });
  bookedDays.clear();
  const redraw = () => {
    byId('calendar').querySelectorAll('button[data-day]').forEach(markCalendarDay);
    byId('calendar-load-key').hidden = !byId('calendar').querySelector('.booked-day');
  };
  redraw();
  try {
    const starts = await request('/calendar-load?' + range);
    if (pending !== calendarLoadRequest || booking.hidden) return;
    bookedDays = new Set(starts.map(timestamp => new Date(timestamp * 1000).getDate()));
    redraw();
  } catch {
    // Choosing a date still works when the optional markers are unavailable.
  }
}

function slotTime(time) {
  const [hours, minutes] = time.split(':').map(Number);
  const start = new Date(day);
  start.setHours(hours, minutes, 0, 0);
  if (start.getHours() !== hours || start.getMinutes() !== minutes) return null;
  return start;
}

function renderHours() {
  byId('time-options').hidden = !day;
  if (!day) return;
  byId('selected-date').textContent = dayFormat.format(day);
  byId('hours').replaceChildren();
  for (let hour = 9; hour <= 20; hour++) {
    const time = String(hour).padStart(2, '0') + ':00';
    const control = button(time, () => {
      timeField.value = time;
      markHour();
    });
    control.disabled = !(slotTime(time) > new Date());
    byId('hours').append(control);
  }
  markHour();
}

function clearDayAgenda() {
  dayAgendaEntries = [];
  byId('day-agenda').hidden = true;
  byId('booking-conflict').hidden = true;
}

async function refreshDayAgenda(chosenDay) {
  const end = new Date(chosenDay);
  end.setDate(end.getDate() + 1);
  const range = new URLSearchParams({ start: chosenDay.toISOString(), end: end.toISOString() });
  try {
    const entries = await request('/week?' + range);
    if (day !== chosenDay) return;
    dayAgendaEntries = entries.filter(entry => entry.id !== moveId && entry.response !== 'absent');
    byId('day-bookings').replaceChildren(...dayAgendaEntries.map(entry => {
      const item = document.createElement('li');
      item.textContent = timeFormat.format(new Date(entry.starts * 1000)) + ' · ' + entry.student_name;
      return item;
    }));
    byId('day-agenda').hidden = !dayAgendaEntries.length;
    markHour();
  } catch {
    // The booking remains available when the optional day view cannot be loaded.
  }
}

function slotBookings(time) {
  if (!day || !time) return [];
  const slot = slotTime(time);
  return dayAgendaEntries.filter(entry => entry.starts * 1000 === slot?.getTime());
}

function markHour() {
  for (const control of byId('hours').children) {
    control.setAttribute('aria-pressed', String(control.textContent === timeField.value));
    const booked = slotBookings(control.textContent).length > 0;
    control.classList.toggle('booked-slot', booked);
    control.setAttribute('aria-label', control.textContent + (booked ? ' · занято' : ''));
  }
  const conflicts = slotBookings(timeField.value);
  const note = byId('booking-conflict');
  note.hidden = !conflicts.length;
  note.textContent = conflicts.length ? 'На это время уже назначено занятие: '
    + conflicts.map(entry => entry.student_name).join(', ') + '.' : '';
}

function changeMonth(offset) {
  month = new Date(month.getFullYear(), month.getMonth() + offset, 1);
  day = null;
  clearDayAgenda();
  renderCalendar();
  refreshCalendarLoad();
  renderHours();
}

async function updateOpenSchedule() {
  if (!pupil || busy || scheduleRefreshPending || document.hidden || section !== 'schedule') return;
  scheduleRefreshPending = true;
  try {
    await loadSchedule(true);
  } catch {
    // The manual refresh button can show the network error without interrupting the open form.
  } finally {
    scheduleRefreshPending = false;
  }
}

async function offerInvite(path) {
  const invite = await request(path, 'POST');
  const link = browserSite ? location.origin + '/site#invite=' + invite.code
    : botName ? 'https://t.me/' + botName + '?startapp=' + invite.code : '';
  byId('share-label').textContent = link ? 'Ссылка-приглашение' : 'Код приглашения';
  byId('share-value').value = link || invite.code;
  byId('share').hidden = false;
  byId('share-value').select();
}

picker.onchange = () => {
  const selected = pupilList.find(entry => String(entry.id) === picker.value);
  if (busy) {
    picker.value = pupil?.id ?? '';
    return;
  }
  run(() => selectPupil(selected));
};
compactCabinet.addEventListener('change', event => {
  const chooser = byId('students');
  if (event.matches && chooser.contains(document.activeElement)) byId('choose-student').focus();
  chooser.open = !event.matches;
});
byId('students').addEventListener('toggle', revealSelectedStudent);
byId('student-query').addEventListener('input', filterStudents);
byId('refresh').onclick = () => run(async () => {
  await loadSchedule();
  if (!booking.hidden) {
    await Promise.all([refreshCalendarLoad(), day && refreshDayAgenda(day)]);
  }
}, 'Расписание обновлено.');
byId('jump-to-booking').onclick = () => {
  if (!booking.hidden) {
    closeBooking();
    return;
  }
  showBooking(true);
  const target = byId('calendar').querySelector('[aria-pressed="true"]')
    ?? byId('calendar').querySelector('[aria-current="date"]:not([disabled])')
    ?? byId('calendar').querySelector('button:not([disabled])');
  target?.focus();
};
byId('close-booking').onclick = closeBooking;
byId('calendar').addEventListener('keydown', event => {
  const active = event.target.closest('button[data-day]');
  if (!active) return;
  const rtl = getComputedStyle(byId('calendar')).direction === 'rtl';
  const steps = { ArrowLeft: rtl ? 1 : -1, ArrowRight: rtl ? -1 : 1, ArrowUp: -7, ArrowDown: 7 };
  const step = steps[event.key];
  if (!Number.isInteger(step)) return;
  event.preventDefault();
  const date = Number(active.dataset.day) + step;
  const target = byId('calendar').querySelector('[data-day="' + date + '"]:not([disabled])');
  if (!target) return;
  active.tabIndex = -1;
  target.tabIndex = 0;
  target.focus();
});
booking.addEventListener('keydown', event => {
  if (event.key === 'Escape' && event.target.type !== 'time') {
    event.preventDefault();
    event.stopPropagation();
    closeBooking();
  }
});
byId('weekly').ontoggle = event => {
  if (event.currentTarget.open) run(loadWeek);
};
for (const [id, offset] of [['current-week', 0], ['next-week', 1]]) {
  byId(id).onclick = () => run(async () => {
    weeklyOffset = offset;
    await loadWeek();
  });
}
function leaveSettings() {
  showActivityPanel(false, false);
  if (!byId('profile-editor').hidden) openProfile(false);
  window.scrollTo(0, 0);
}
function sectionButton(id) {
  return byId(id === 'directory' ? 'show-students' : 'show-' + id);
}
const menuToggle = byId('menu-toggle');
function setMenu(open) {
  menuToggle.setAttribute('aria-expanded', String(open));
}
byId('pilot-start').onclick = () => {
  byId('pilot').open = false;
  byId('show-students').click();
};
byId('chat-directory').onclick = () => byId('show-students').click();
menuToggle.onclick = () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true');
compactCabinet.addEventListener('change', () => setMenu(false));
document.addEventListener('click', event => {
  if (!event.target.closest('#menu-toggle,#preview-tools')) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
    setMenu(false);
    menuToggle.focus();
  }
});
byId('preview-role').addEventListener('change', () => setMenu(false));

function filterDirectory() {
  const words = normalizeStudentName(byId('directory-search').value).split(/\s+/);
  const cards = byId('student-cards').children;
  let count = 0;
  for (const card of cards) {
    card.hidden = !words.every(word => card.dataset.name.includes(word));
    if (!card.hidden) count++;
  }
  byId('directory-status').textContent = count
    ? 'Показано ' + count + ' из ' + cards.length + ' · Посещаемость за 30 дней'
    : 'Никого не нашли. Проверьте имя или фамилию.';
}
byId('directory-search').oninput = filterDirectory;

const learner = byId('learner');
byId('schedule-profile').onclick = () => showLearner(pupil);
byId('learner-close').onclick = () => learner.close();
learner.onclose = () => {
  if (learner.open) return;
  learner.onscroll = null;
  for (const id of ['learner-body','learner-name','learner-avatar','learner-next','learner-links']) byId(id).replaceChildren();
};

async function showLearner(person) {
  if (person?.role !== 'tutor') return;
  byId('learner-close').textContent = section === 'directory' ? '← Все ученики' : '← К расписанию';
  const root = document.createElement('div');
  byId('learner-body').replaceChildren(root);
  byId('learner-name').textContent = person.student_name;
  const avatar = byId('learner-avatar');
  avatar.textContent = initials(person.student_name, 'У');
  if (person.student_photo) {
    const portrait = document.createElement('img');
    portrait.src = person.student_photo;
    portrait.alt = '';
    portrait.onerror = () => portrait.remove();
    avatar.append(portrait);
  }
  byId('learner-next').textContent = 'Загрузка расписания…';
  const links = byId('learner-links');
  links.replaceChildren();
  for (const [target,label] of [['chat','Чат'],['schedule','Расписание']]) {
    links.append(button(label, () => {
      learner.close();
      run(() => selectPupil(person,target));
      window.scrollTo(0,0);
    },target === 'chat'));
  }
  learner.showModal();
  learner.scrollTop = 0;
  const path = '/pupils/' + person.id + '/';
  function node(parent,tag,text='',cls='') {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    el.textContent = text;
    parent.append(el);
    return el;
  }
  const metrics = node(root,'div','','learner-metrics');
  function metric(label) {
    const box = node(metrics,'div');
    node(box,'span',label);
    return node(box,'strong','…');
  }
  const visited = metric('Посещено · 30 дней');
  const pending = metric('Домашка · сдано');
  const remaining = metric('Осталось занятий');
  const jumps = node(root,'nav','','learner-jumps');
  jumps.setAttribute('aria-label','Разделы профиля ученика');
  function block(title,short) {
    const section = node(root,'section');
    const heading = node(section,'h3',title);
    heading.tabIndex = -1;
    jumps.append(button(short,() => {
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
      updateJump();
    }));
    return node(section,'div','Загрузка…');
  }
  const history = block('История занятий','Уроки');
  const work = block('Домашние задания','Домашка');
  const ledger = block('История оплат','Оплаты');
  const family = block('Родители','Семья');
  const sections = [...root.querySelectorAll('section')];
  function updateJump() {
    const top = jumps.getBoundingClientRect().bottom + 30;
    const atEnd = learner.scrollTop > 0 && learner.scrollTop + learner.clientHeight >= learner.scrollHeight - 2;
    const focused = sections.findIndex(el => el.firstElementChild === document.activeElement);
    let index = 0;
    sections.forEach((el,i) => { if (el.getBoundingClientRect().top <= top) index = i; });
    if (atEnd) index = focused >= 0 ? focused : sections.length - 1;
    [...jumps.children].forEach((el,i) => {
      if (i === index) el.setAttribute('aria-current','location');
      else el.removeAttribute('aria-current');
    });
  }
  learner.onscroll = updateJump;
  updateJump();
  family.id = 'learner-family';
  family.textContent = '';
  for (const name of person.parents || []) node(family,'p',name,'family-name');
  if (!person.parents?.length) family.textContent = 'Родитель пока не подключён';
  const unavailable = 'Данные временно недоступны';
  const current = () => root.isConnected && learner.open;
  const get = key => request(path + key).catch(() => null);
  const lessons = get('lessons');
  const reports = get('reports');
  const tasks = get('assignments');
  const pack = get('package');
  const overview = get('overview');
  function showPackage(data) {
    remaining.textContent = data ? (data.remaining ?? 'Нет пакета') : '—';
    payment.textContent = !data ? unavailable : data.paid == null ? 'Пакет пока не задан'
      : 'Оплачено ' + data.paid + ' · Осталось ' + data.remaining;
  }
  const payment = document.createElement('p');
  ledger.before(payment);
  for (const [section,target,label] of [[work,'assignments','К заданиям'],[ledger,'package','Управление пакетом']]) {
    section.after(button(label,() => {
      learner.close();
      run(() => selectPupil(person,target));
      window.scrollTo(0,0);
    }));
  }
  pack.then(data => {
    if (!current()) return;
    showPackage(data);
    if (!data) { ledger.textContent = unavailable; return; }
    paymentPanel(ledger,person,data,next => {
      showPackage(next);
      const card = [...byId('student-cards').children].find(item => item.dataset.id === String(person.id));
      const count = card?.querySelector('dd:last-child');
      if (count) {
        count.textContent = next.remaining;
        count.classList.toggle('low-balance',next.remaining <= 1);
      }
    });
  });
  overview.then(a => {
    if (!current()) return;
    byId('learner-next').textContent = !a ? 'Расписание временно недоступно' : a.next_lesson
      ? 'Следующий урок · ' + lessonFormat.format(new Date(a.next_lesson*1000)) : 'Следующий урок пока не назначен';
    const total = a && a.present+a.missed+a.unmarked;
    visited.textContent = !a ? '—' : total ? a.present + ' из ' + total : 'Нет занятий';
    if (total) node(visited.parentNode,'small','Пропущено ' + a.missed + ' · Без отметки ' + a.unmarked);
  });
  tasks.then(items => {
    if (!current()) return;
    pending.textContent = !items ? '—' : items.length ? items.filter(t => t.submitted_at).length + ' из ' + items.length : 'Нет заданий';
    work.textContent = !items ? unavailable : items.length ? '' : 'Заданий пока нет';
    for (const t of items || []) {
      const row = node(work,'article','','learner-entry');
      node(row,'strong',t.title);
      const status = !t.submitted_at ? 'Не сдано' : t.review === 'changes' ? 'На доработке' : t.review ? 'Принято' : 'На проверке';
      node(row,'span',status,'learner-tag');
      if (t.instructions) node(row,'p',t.instructions);
      if (t.feedback) node(row,'p','Комментарий · ' + t.feedback);
    }
  });
  const items = await lessons;
  if (!current()) return;
  if (!items) { history.textContent = unavailable; return; }
  const past = items.filter(l => l.starts*1000 <= Date.now()).sort((x,y) => y.starts-x.starts);
  history.textContent = past.length ? '' : 'Прошедших занятий пока нет';
  if (!past.length) return;
  const filters = node(history,'div','','lesson-filters');
  const periods = new Set(past.map(l => monthFormat.format(new Date(l.starts*1000))));
  let period = '';
  if (periods.size > 1) {
    const choice = node(filters,'select');
    choice.setAttribute('aria-label','Месяц занятий');
    choice.add(new Option('Все месяцы',''));
    for (const month of periods) choice.add(new Option(month,month));
    choice.onchange = () => { period = choice.value; renderHistory(); };
  }
  const list = node(history,'div');
  let notes = new Map();
  let selected = '';
  function renderHistory() {
    list.replaceChildren();
    const rows = past.filter(l => (!selected || (l.attendance || 'unknown') === selected)
      && (!period || monthFormat.format(new Date(l.starts*1000)) === period));
    for (const l of rows) {
      const row = node(list,'article','','learner-entry');
      node(row,'strong',lessonFormat.format(new Date(l.starts*1000)));
      node(row,'span',attendanceLabels[l.attendance] || 'Без отметки','learner-tag ' + (l.attendance || 'unknown'));
      const r = notes.get(l.id);
      if (r?.topic) node(row,'p',r.topic);
      if (r?.practice) node(row,'p','Проверить · ' + r.practice);
      if (r?.parent_note) {
        const details = node(row,'details');
        node(details,'summary','Комментарий для родителя');
        node(details,'p',r.parent_note);
      }
    }
    if (!rows.length) node(list,'p','Таких занятий пока нет');
  }
  for (const [key,label] of [['','Все'],['present','Посетил'],['missed','Пропустил'],['unknown','Без отметки']]) {
    const filter = button(label,() => {
      selected = key;
      for (const el of filters.querySelectorAll('button')) el.setAttribute('aria-pressed',String(el === filter));
      renderHistory();
    });
    filter.setAttribute('aria-pressed',String(!key));
    filters.append(filter);
  }
  renderHistory();
  const results = await reports;
  if (!current()) return;
  if (!results) node(history,'p','Итоги уроков временно недоступны');
  else {
    notes = new Map(results.map(r => [r.lesson_id,r]));
    renderHistory();
  }
}

async function loadDirectory() {
  const grid = byId('student-cards');
  grid.replaceChildren();
  byId('directory-search').value = '';
  const pending = pupilList.filter(person => person.role === 'tutor').map(person => {
    const card = document.createElement('article');
    card.dataset.id = person.id;
    card.dataset.name = normalizeStudentName(person.student_name);
    const heading = document.createElement('h3');
    const avatar = document.createElement(person.student_photo ? 'img' : 'span');
    if (person.student_photo) {
      avatar.src = person.student_photo;
      avatar.alt = '';
    } else {
      avatar.textContent = initials(person.student_name, 'У');
      avatar.setAttribute('aria-hidden', 'true');
    }
    const contact = button('', () => showLearner(person));
    card.onclick = event => {
      if (!event.target.closest('button')) { contact.focus({preventScroll:true}); showLearner(person); }
    };
    contact.className = 'student-contact';
    contact.setAttribute('aria-haspopup','dialog');
    contact.setAttribute('aria-controls','learner');
    contact.setAttribute('aria-label', 'Профиль · ' + person.student_name);
    contact.append(avatar, person.student_name);
    heading.append(contact);
    const stats = document.createElement('dl');
    stats.textContent = 'Загружаем данные…';
    const actions = document.createElement('div');
    for (const [target, title] of [['schedule','Расписание'],['assignments','Домашка'],['chat','Чат']]) {
      actions.append(button(title, () => run(async () => {
        await selectPupil(person, target);
        window.scrollTo(0, 0);
      })));
    }
    card.append(heading, stats, actions);
    grid.append(card);
    return async () => {
      try {
        const data = await request('/pupils/' + person.id + '/overview');
        stats.replaceChildren();
        function metric(label, value, low = false) {
          const key = document.createElement('dt');
          key.textContent = label;
          const detail = document.createElement('dd');
          detail.textContent = value;
          if (low) detail.className = 'low-balance';
          stats.append(key,detail);
        }
        metric('Посещено', data.present);
        metric('Пропуски', data.missed);
        if (data.unmarked) metric('Без отметки',data.unmarked);
        metric('Домашка · не сдано',data.awaiting_submission);
        metric('На проверке',data.awaiting_review);
        if (data.returned) metric('На доработке',data.returned);
        metric('Осталось занятий',data.remaining ?? 'Нет пакета',data.remaining != null && data.remaining <= 1);
      } catch {
        stats.textContent = 'Не удалось получить данные. Откройте вкладку ещё раз.';
      }
    };
  });
  filterDirectory();
  const firstCard = grid.firstElementChild;
  void Promise.all(Array.from({length:4},async () => {
    while (pending.length && grid.contains(firstCard)) await pending.shift()();
  }));
}
for (const id of Object.keys(cabinetSections)) {
  sectionButton(id).onclick = () => run(() => {
    leaveSettings();
    if (compactCabinet.matches) menuToggle.focus();
    else sectionButton(id).focus();
    return openSection(id);
  });
}
byId('refresh-overview').onclick = () => run(loadOverview, 'Обзор обновлён.');
byId('show-activity').onclick = () => {
  if (!busy && !byId('profile-editor').hidden) openProfile(false);
  if (!byId('activity').hidden) {
    showActivityPanel(false);
    return;
  }
  run(async () => {
    const record = await request('/site/activity');
    renderActivity(record);
    showActivityPanel(true);
    byId('close-activity').focus();
  });
};
byId('close-activity').onclick = () => showActivityPanel(false);
byId('activity').onkeydown = event => {
  if (event.key === 'Escape') showActivityPanel(false);
};
byId('mark-activity').onclick = () => run(async () => {
  renderActivity(await request('/site/activity', 'PUT', {
    through: activityRecord.through, observed_at: activityRecord.observed_at,
  }));
  byId('close-activity').focus();
});
for (const [id, destination] of [['overview-schedule', 'schedule'], ['overview-work', 'assignments'], ['overview-package', 'package']]) {
  byId(id).onclick = () => run(async () => {
    await openSection(destination);
    byId('show-' + destination).focus();
  });
}
byId('overview-history').onclick = () => run(async () => {
  await openSection('schedule');
  const history = byId('history');
  if (history.hidden) {
    byId('show-schedule').focus();
    message('Прошедших занятий пока нет.');
    return;
  }
  history.open = true;
  history.querySelector('summary').focus();
});
byId('refresh-assignments').onclick = () => run(loadAssignments, 'Домашние задания обновлены.');
byId('refresh-package').onclick = () => run(loadLessonPackage, 'Пакет обновлён.');
byId('package-form').onsubmit = event => {
  event.preventDefault();
  const { paid, remaining } = event.currentTarget.elements;
  if (remaining.valueAsNumber > paid.valueAsNumber) {
    message('Остаток не может быть больше числа оплаченных занятий.');
    return;
  }
  run(async () => {
    const pack = await request(packagePath(), 'PUT', {
      paid: paid.valueAsNumber, remaining: remaining.valueAsNumber, revision: packageRevision,
    });
    showLessonPackage(pack);
    await paymentPanel(byId('package-ledger'),pupil,pack,showLessonPackage);
  }, 'Пакет сохранён.');
};
byId('assignment-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const title = form.elements.title.value.trim();
  const instructions = form.elements.instructions.value.trim();
  if (!title) {
    message('Введи название задания.');
    return;
  }
  run(async () => {
    await request(assignmentPath(), 'POST', { title, instructions });
    form.reset();
    await loadAssignments();
  }, 'Задание выдано.');
};
byId('previous').onclick = () => changeMonth(-1);
byId('next').onclick = () => changeMonth(1);
byId('cancel-move').onclick = closeBooking;
byId('edit-profile').onclick = () => {
  if (busy) return;
  showActivityPanel(false, false);
  const open = byId('profile-editor').hidden;
  const canEdit = preview ? preview.role === 'tutor' : browserSite ? siteCanTutor : pupil?.role === 'tutor' || !pupil;
  byId('subject-label').hidden = !canEdit;
  openProfile(open);
  const form = byId('payment-settings');
  form.hidden = true;
  if (open && canEdit) {
    run(async () => {
      const settings = await request('/profile/payment');
      if (byId('profile-editor').hidden) return;
      form.reset();
      const sbp = /^СБП · (\+7\d{10}) · Демобанк$/.exec(settings.details);
      const card = /^Карта · (\d{13,19}) · Демобанк$/.exec(settings.details);
      if (sbp) form.elements.phone.value = sbp[1];
      else if (card) {
        form.elements.transfer.value = 'card';
        form.elements.cardNumber.value = card[1];
      } else if (settings.details) {
        form.elements.transfer.value = 'other';
        form.elements.details.value = settings.details;
      }
      updateTransfer(form);
      form.hidden = false;
    });
  }
};
byId('close-profile').onclick = () => openProfile(false);
byId('back-to-cabinet').onclick = () => openProfile(false);
const profileLinks = document.querySelectorAll('.profile-bar a');
function markProfileSection(id) {
  for (const link of profileLinks) {
    if (link.hash === '#' + id) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
for (const link of profileLinks) {
  link.onclick = event => {
    event.preventDefault();
    const section = byId(link.hash.slice(1));
    if (section.hidden) return;
    if (section.tagName === 'DETAILS') section.open = true;
    markProfileSection(section.id);
    section.tabIndex = -1;
    section.focus({preventScroll: true});
    section.scrollIntoView({block: 'start'});
  };
}
function updateTransfer(form) {
  const method = form.elements.transfer.value;
  byId('phone-label').hidden = method !== 'sbp';
  byId('card-label').hidden = method !== 'card';
  byId('other-label').hidden = method !== 'other';
  byId('bank-label').hidden = method === 'other';
  byId('transfer-status').textContent = '';
}
byId('payment-settings').elements.transfer.onchange = event => updateTransfer(event.target.form);
byId('payment-settings').onsubmit = event => {
  event.preventDefault();
  const fields = event.currentTarget.elements;
  const status = byId('transfer-status');
  let details = fields.details.value.trim();
  if (fields.transfer.value === 'sbp') {
    const phone = fields.phone.value.replace(/[ ()-]/g, '');
    if (!/^(?:\+7|7|8)?\d{10}$/.test(phone)) {
      status.textContent = 'Укажи номер телефона с кодом +7.';
      return;
    }
    details = 'СБП · +7' + phone.slice(-10) + ' · ' + fields.bank.value;
  } else if (fields.transfer.value === 'card') {
    const card = fields.cardNumber.value.replace(/[ -]/g, '');
    if (!/^\d{13,19}$/.test(card)) {
      status.textContent = 'Введи от 13 до 19 цифр номера карты.';
      return;
    }
    details = 'Карта · ' + card + ' · ' + fields.bank.value;
  }
  run(async () => {
    await request('/profile/payment', 'PUT', { details });
    status.textContent = 'Реквизиты сохранены.';
  });
};
timeField.oninput = markHour;
byId('invite-student').onclick = () => run(() => offerInvite('/invites/student'));
byId('invite-parent').onclick = () => run(() => offerInvite('/pupils/' + pupil.id + '/invites/parent'));
byId('allow-notifications').onclick = () => {
  webApp.requestWriteAccess(granted => {
    message(granted ? 'Бот может отправлять уведомления.' : 'Разрешение на уведомления не выдано.');
    if (granted) byId('allow-notifications').hidden = true;
  });
};
byId('copy-invite').onclick = () => run(async () => {
  const field = byId('share-value');
  field.select();
  try {
    await navigator.clipboard.writeText(field.value);
  } catch {
    throw new Error('Приглашение выделено. Скопируй его вручную.');
  }
}, 'Приглашение скопировано.');

function resetInvitePreview() {
  reviewedInvite = '';
  byId('invite-preview').textContent = '';
  byId('accept-invite').textContent = 'Проверить приглашение';
}

byId('accept').elements.code.oninput = resetInvitePreview;
byId('accept').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  const code = form.elements.code.value.trim();
  if (code !== reviewedInvite) {
    run(async () => {
      const invite = await request('/invites/preview', 'POST', { code });
      if (form.elements.code.value.trim() !== code) return;
      reviewedInvite = code;
      byId('invite-preview').textContent = (invite.kind === 'student' ? 'Тебя приглашает репетитор ' : 'Тебя приглашает ученик ') + invite.invited_by + '.';
      byId('accept-invite').textContent = 'Принять приглашение';
    });
    return;
  }
  run(async () => {
    const connection = await request('/invites/accept', 'POST', { code });
    form.reset();
    resetInvitePreview();
    await loadPupils(connection.id);
  }, 'Приглашение принято.');
};

byId('profile-form').elements.photo.onchange = async event => {
  const field = event.currentTarget;
  const file = field.files[0];
  const feedback = byId('photo-feedback');
  feedback.textContent = '';
  showPhoto('profile-preview', profile?.photo);
  byId('profile-monogram').hidden = Boolean(profile?.photo);
  if (!file) return;
  try {
    const preview = await prepareTutorPhoto(file);
    if (field.files[0] === file) {
      showPhoto('profile-preview', preview);
      byId('profile-monogram').hidden = true;
    }
  } catch (error) {
    if (field.files[0] === file) feedback.textContent = error.message;
  }
};

byId('profile-form').onsubmit = event => {
  event.preventDefault();
  const { firstName, lastName, patronymic, subject, photo } = event.currentTarget.elements;
  const first = firstName.value.trim();
  const last = lastName.value.trim();
  const file = photo.files[0];
  if (!first || !last) {
    byId('photo-feedback').textContent = 'Заполни имя и фамилию.';
    return;
  }
  run(async () => {
    const avatar = file ? await prepareTutorPhoto(file) : null;
    profile = await request('/profile', 'PUT', { first_name: first, last_name: last,
      patronymic: patronymic.value.trim(), subject: subject.value.trim(), photo: avatar });
    showOwner();
    openProfile(false);
    await loadPupils();
  }, 'Профиль сохранён.');
};

booking.onsubmit = event => {
  event.preventDefault();
  const starts = day && slotTime(timeField.value);
  if (!(starts > new Date())) {
    message('Выбери день и время в будущем.');
    return;
  }
  const moving = moveId;
  run(async () => {
    const path = moving ? '/lessons/' + moving : '/pupils/' + pupil.id + '/lessons';
    await request(path, moving ? 'PATCH' : 'POST', { starts: starts.toISOString() });
    closeBooking();
    await loadSchedule();
  }, moving ? 'Новое время сохранено.' : 'Занятие назначено.');
};

async function loadCabinet() {
  const [settings, account] = await Promise.all([request('/settings'), request('/profile')]);
  botName = settings.main_app_bot ?? '';
  profile = account;
  await loadPupils();
  showOwner();
  byId('workspace').hidden = false;
}

function showAccessForm(mode) {
  const forms = [
    ['signin', 'sign-in-form', 'open-sign-in', 'Вход в кабинет'],
    ['signup', 'sign-up-form', 'open-sign-up', 'Приглашение в Space Cadence'],
    ['recovery', 'recovery-reset-form', 'open-recovery', 'Восстановление доступа'],
  ];
  for (const [view, form, tab, title] of forms) {
    const active = view === mode;
    byId(form).hidden = !active;
    byId(tab).setAttribute('aria-pressed', String(active));
    if (active) byId('access-title').textContent = title;
  }
  byId('recovery-reset-result').hidden = true;
  byId('reset-recovery-code').value = '';
}

function showSignupDetails(code, info) {
  reviewedSiteCode = code;
  byId('signup-invite-name').textContent = info;
  byId('signup-details').hidden = !code;
  for (const field of byId('signup-details').querySelectorAll('input')) field.disabled = !code;
}

async function checkSiteCode() {
  const field = byId('sign-up-form').elements.code;
  const code = field.value.trim();
  if (!field.reportValidity()) return;
  await run(async () => {
    const invite = await request('/site/invite', 'POST', { code });
    if (field.value.trim() === code) showSignupDetails(code, invite.message);
  });
}

const accountEvents = browserSite && 'BroadcastChannel' in window
  ? new BroadcastChannel('cadence-account') : null;
if (accountEvents) {
  accountEvents.onmessage = () => {
    if (!byId('sign-out').hidden) {
      document.body.hidden = true;
      location.replace('/site');
    }
  };
}

async function openBrowserCabinet() {
  const settings = await request('/site/capabilities');
  siteCanTutor = settings.can_tutor;
  byId('invite-student').hidden = !siteCanTutor;
  await loadCabinet();
  byId('site-access').hidden = true;
  byId('sign-out').hidden = false;
  byId('show-activity').hidden = false;
  byId('demo-links').hidden = true;
  window.setTimeout(refreshActivityBadge, 0);
  if (/^[A-Za-z0-9_-]{32}$/.test(siteInvite)) {
    byId('accept').elements.code.value = siteInvite;
    byId('accept-box').open = true;
  }
}

async function openBrowserSite() {
  if (siteInvite) history.replaceState(null, '', location.pathname + location.search);
  try {
    await openBrowserCabinet();
    message('');
  } catch (error) {
    if (error.status !== 401) {
      message(error.message);
      return;
    }
    message('');
    byId('site-access').hidden = false;
    showAccessForm(siteInvite ? 'signup' : 'signin');
    if (siteInvite) {
      byId('sign-up-form').elements.code.value = siteInvite;
      await checkSiteCode();
    }
  }
}

byId('open-sign-in').onclick = () => showAccessForm('signin');
byId('open-sign-up').onclick = () => showAccessForm('signup');
byId('open-recovery').onclick = () => showAccessForm('recovery');
byId('recovery-done').onclick = () => {
  showAccessForm('signin');
  byId('sign-in-form').elements.login.focus();
};
byId('recovery-code-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  run(async () => {
    const { code } = await request('/site/recovery/code', 'POST', { password: form.elements.password.value });
    form.reset();
    const field = byId('profile-recovery-code');
    field.value = code;
    byId('recovery-code-result').hidden = false;
    field.select();
  });
};
byId('recovery-reset-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  run(async () => {
    const { code } = await request('/site/recovery/reset', 'POST', Object.fromEntries(new FormData(form)));
    byId('sign-in-form').elements.login.value = form.elements.login.value.trim();
    form.reset();
    form.hidden = true;
    const field = byId('reset-recovery-code');
    field.value = code;
    byId('recovery-reset-result').hidden = false;
    field.select();
  });
};
for (const [control, input] of [['copy-profile-recovery', 'profile-recovery-code'], ['copy-reset-recovery', 'reset-recovery-code']]) {
  byId(control).onclick = () => run(async () => {
    const field = byId(input);
    field.select();
    try {
      await navigator.clipboard.writeText(field.value);
    } catch {
      throw new Error('Код выделен. Скопируй его вручную.');
    }
  }, 'Код скопирован.');
}
byId('sign-up-form').elements.code.oninput = () => showSignupDetails('', '');
byId('signup-invite-check').onclick = checkSiteCode;
for (const [id, endpoint] of [['sign-in-form', 'sign-in'], ['sign-up-form', 'sign-up']]) {
  byId(id).onsubmit = event => {
    event.preventDefault();
    const form = event.currentTarget;
    if (id === 'sign-up-form' && form.elements.code.value.trim() !== reviewedSiteCode) {
      checkSiteCode();
      return;
    }
    run(async () => {
      await request('/site/' + endpoint, 'POST', Object.fromEntries(new FormData(form)));
      form.reset();
      accountEvents?.postMessage('changed');
      await openBrowserCabinet();
      if (id === 'sign-up-form') {
        byId('accept').elements.code.value = '';
        byId('accept-box').open = false;
      }
    });
  };
}
byId('end-others').onclick = async event => {
  if (!confirm('Завершить все сеансы, кроме текущего?')) return;
  const control = event.currentTarget;
  const status = byId('session-result');
  control.disabled = true;
  status.textContent = 'Завершаем сеансы…';
  try {
    const result = await request('/site/sign-out-others', 'POST');
    status.textContent = result.count ? 'Завершено сеансов — ' + result.count : 'Других сеансов нет.';
  } catch (error) {
    status.textContent = 'Не удалось подтвердить выход. ' + error.message;
  } finally {
    control.disabled = false;
  }
};
byId('sign-out').onclick = async event => {
  const control = event.currentTarget;
  control.disabled = true;
  try {
    await request('/site/sign-out', 'POST');
    accountEvents?.postMessage('changed');
    location.replace('/site');
  } catch {
    control.disabled = false;
    message('Не удалось выйти. Проверьте соединение и повторите попытку.');
  }
};

async function initialize() {
  if (preview || browserSite) document.querySelector('.brand').href = 'welcome.html';
  window.setInterval(() => {
    if (section === 'chat' && !document.hidden) fetchMessages(conversation, false, true);
  }, 5000);

  if (preview) {
    byId('preview-notice').hidden = false;
    byId('preview-tools').hidden = false;
    byId('show-activity').hidden = false;
    byId('invite-student').hidden = true;
    byId('accept-box').hidden = true;
    byId('demo-links').hidden = true;
    byId('preview-role').onchange = event => {
      if (busy) {
        event.currentTarget.value = preview.role;
        return;
      }
      preview.useRole(event.currentTarget.value);
      showActivityPanel(false, false);
      byId('profile-editor').hidden = true;
      byId('payment-settings').reset();
      byId('payment-settings').hidden = true;
      byId('edit-profile').setAttribute('aria-expanded', 'false');
      run(loadCabinet).then(refreshActivityBadge);
    };
    await run(loadCabinet);
    await refreshActivityBadge();
    return;
  }

  if (browserSite) {
    await openBrowserSite();
    let checking = false;
    async function checkSession() {
      if (checking || document.hidden || byId('sign-out').hidden) return;
      checking = true;
      try { await request('/site/capabilities'); }
      catch { /* A temporary network error does not mean the session was revoked. */ }
      finally { checking = false; }
    }
    window.addEventListener('pageshow', event => {
      if (event.persisted) location.reload();
    });
    document.addEventListener('visibilitychange', checkSession);
    window.setInterval(checkSession, 60000);
    window.addEventListener('focus', updateOpenSchedule);
    window.setInterval(updateOpenSchedule, 15000);
    window.addEventListener('focus', refreshActivityBadge);
    window.setInterval(refreshActivityBadge, 15000);
    return;
  }

  if (!window.Telegram?.WebApp) {
    await new Promise(resolve => {
      const sdk = document.createElement('script');
      sdk.src = 'https://telegram.org/js/telegram-web-app.js';
      const timeout = setTimeout(resolve, 6000);
      sdk.onload = sdk.onerror = () => {
        clearTimeout(timeout);
        resolve();
      };
      document.head.append(sdk);
    });
  }
  webApp = window.Telegram?.WebApp;
  authData = webApp?.initData;
  webApp?.ready();
  if (!authData) {
    message('Открой общее расписание из Telegram. Образец кабинетов можно посмотреть здесь.');
    return;
  }

  const invite = new URLSearchParams(authData).get('start_param');
  if (invite && /^[A-Za-z0-9_-]{32}$/.test(invite)) byId('accept').elements.code.value = invite;
  run(async () => {
    await loadCabinet();
    byId('allow-notifications').hidden = !webApp.isVersionAtLeast?.('6.9') || webApp.initDataUnsafe?.user?.allows_write_to_pm === true;
  });
  window.addEventListener('focus', updateOpenSchedule);
  window.setInterval(updateOpenSchedule, 15000);
}

initialize();
