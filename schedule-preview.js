function createSchedulePreview() {
  const people = {
    tutor: { first_name: 'Анна', last_name: 'Крылова', photo: null },
    student: { first_name: 'Мария', last_name: 'Волкова', photo: null },
    parent: { first_name: 'Ольга', last_name: 'Волкова', photo: null },
    studentTwo: { first_name: 'Илья', last_name: 'Морозов', photo: null },
    studentThree: { first_name: 'Софья', last_name: 'Лебедева', photo: null },
  };
  const roster = ['student', 'studentTwo', 'studentThree'];
  const activity = [];
  const conversations = new Map();
  const reports = new Map();
  let nextMessageId = 1;
  const chatEntries = id => {
    if (!conversations.has(id)) conversations.set(id, []);
    return conversations.get(id);
  };
  const publicMessage = (entry, viewer) => ({
    id: entry.id, text: entry.text, sent_at: entry.sent_at, mine: entry.sender === viewer,
    homework: entry.homework ?? null,
  });
  const name = key => [people[key].first_name, people[key].last_name].join(' ');
  let role = 'tutor';
  let nextId = 1;
  let nextNotice = 1;
  const hour = 3600;

  function startAt(offset, hours, minutes = 0) {
    const time = new Date();
    time.setDate(time.getDate() + offset);
    time.setHours(hours, minutes, 0, 0);
    return Math.floor(time.getTime() / 1000);
  }

  function lesson(pupil_id, starts, response = null, attendance = null) {
    return { id: nextId++, pupil_id, starts, response, attendance };
  }

  const lessons = [
    lesson(1, startAt(1, 16, 30), 'confirmed'),
    lesson(1, startAt(4, 17, 0)),
    lesson(1, startAt(8, 16, 30)),
    lesson(1, startAt(-3, 17), 'confirmed', 'present'),
    lesson(1, startAt(-6, 17), 'absent', 'missed'),
    lesson(1, startAt(-8, 17), 'confirmed'),
    lesson(2, startAt(2, 15), 'move'),
    lesson(2, startAt(6, 15)),
    lesson(3, startAt(3, 18)),
  ];

  const assignments = [
    { id: 1, pupil_id: 1, title: 'Дроби', instructions: 'Реши задачи 3–6 и пришли фото решения.', submitted_at: null },
    { id: 2, pupil_id: 2, title: 'Уравнения', instructions: 'Реши первые три уравнения с занятия.', submitted_at: null },
  ];
  const photos = new Map();
  const payments = new Map();
  const packages = new Map([[1, { paid: 8, remaining: 1, revision: 1 }]]);
  let paymentDetails = 'СБП · +70000000000 · Демобанк';
  function summary({ id, title, instructions, submitted_at, revision = 0, review = null, feedback = '' }) {
    return { id, title, instructions, submitted_at, revision, review, feedback: role === 'parent' ? '' : feedback };
  }

  function savePreviewPhoto(task, photo) {
    if (photos.get(task.id) === photo) {
      if (task.review === 'changes') throw new Error('Выбери фото исправленной работы.');
      return;
    }
    if (task.review === 'accepted') throw new Error('Работа уже принята.');
    Object.assign(task, { submitted_at: Math.floor(Date.now() / 1000), revision: (task.revision ?? 0) + 1,
      review: null, feedback: '' });
    photos.set(task.id, photo);
    notify(['tutor'], task.pupil_id, 'assignments', task.id, 'Ученик сдал работу. Можно проверить.');
  }

  function notify(audience, pupil_id, section, target_id, message) {
    for (const recipient of audience) {
      if (pupil_id !== 1 && recipient !== 'tutor') continue;
      activity.unshift({
        id: nextNotice++, recipient, pupil_id, section, target_id, message,
        visible_at: Math.floor(Date.now() / 1000), read_at: null,
      });
    }
  }

  notify(['tutor'], 2, 'schedule', lessons.find(item => item.response === 'move').id, 'Родитель попросил перенести занятие.');
  notify(['student'], 1, 'assignments', 1, 'Репетитор выдал новое задание.');
  notify(['parent'], 1, 'schedule', lessons[0].id, 'Репетитор назначил занятие.');

  function pupil(id) {
    return {
      id, role, tutor_name: name('tutor'),
      student_name: name(roster[id - 1]), parents: role === 'tutor' && id === 1 ? [name('parent')] : [],
      student_photo: people[roster[id - 1]].photo,
    };
  }

  function bookingTime(body) {
    const starts = Math.floor(Date.parse(body.starts) / 1000);
    if (!(starts > Date.now() / 1000)) throw new Error('Выбери время в будущем.');
    return starts;
  }

  async function request(path, method, body) {
    if (path === '/settings') return { main_app_bot: null };
    if (path === '/site/activity' || path === '/site/activity?summary=true') {
      const entries = activity.filter(item => item.recipient === role).filter((item, index, own) => {
        if (item.section !== 'package') return true;
        const remaining = packages.get(item.pupil_id)?.remaining;
        return remaining !== undefined && remaining <= 1
          && own.find(notice => notice.section === 'package' && notice.pupil_id === item.pupil_id) === item;
      });
      if (method === 'PUT') {
        for (const item of entries.filter(notice => notice.id <= body.through)) item.read_at = Date.now() / 1000;
      }
      return {
        unread: entries.filter(item => item.read_at === null).length,
        through: entries[0]?.id ?? null,
        observed_at: Math.floor(Date.now() / 1000),
        entries: path.includes('?') ? [] : entries.map(item => ({
          ...item, student_name: name(roster[item.pupil_id - 1]), tutor_name: name('tutor'),
        })),
      };
    }
    if (path === '/attendance-summary' && role === 'tutor') {
      const now = Date.now() / 1000;
      return roster.map((key, index) => {
        const recent = lessons.filter(item => item.pupil_id === index + 1 && item.starts <= now && item.starts >= now - 30 * 86400);
        return { id: index + 1, student_name: name(key), total: recent.length,
          present: recent.filter(item => item.attendance === 'present').length,
          missed: recent.filter(item => item.attendance === 'missed').length };
      });
    }
    const reportList = /^\/pupils\/(\d+)\/reports$/.exec(path);
    if (reportList && (role === 'tutor' || (role === 'parent' && reportList[1] === '1'))) {
      return lessons.filter(item => item.pupil_id === Number(reportList[1]) && reports.has(item.id))
        .sort((a, b) => b.starts - a.starts)
        .map(item => ({ ...reports.get(item.id), starts: item.starts, attendance: item.attendance }));
    }
    const report = /^\/lessons\/(\d+)\/report$/.exec(path);
    if (report && method === 'PUT' && role === 'tutor') {
      const id = Number(report[1]);
      if (!lessons.find(item => item.id === id)?.attendance) throw new Error('Сначала отметь посещаемость.');
      const saved = { ...body, lesson_id: id, revision: body.revision + 1 };
      reports.set(id, saved);
      return saved;
    }
    if (path === '/profile') {
      if (method === 'PUT') people[role] = { ...body, photo: body.photo ?? people[role].photo };
      return { ...people[role] };
    }
    if (path === '/profile/payment' && role === 'tutor') {
      if (method === 'PUT') paymentDetails = body.details;
      return { details: paymentDetails };
    }
    if (path === '/pupils') return role === 'tutor' ? roster.map((_, index) => pupil(index + 1)) : [pupil(1)];
    if (path === '/priorities' && role === 'tutor') {
      const moves = lessons.filter(item => item.response === 'move' && !item.attendance)
        .map(item => ({ ...item, section: 'schedule', when: item.starts, title: null }));
      const pending = assignments.filter(item => item.submitted_at !== null && !item.review)
        .map(item => ({ ...item, section: 'assignments', when: item.submitted_at }));
      const tasks = [...moves, ...pending];
      return {
        total: tasks.length,
        entries: tasks.slice(0, 16).map(item => ({
          section: item.section, target_id: item.id, pupil_id: item.pupil_id, when: item.when,
          student_name: name(roster[item.pupil_id - 1]), title: item.title,
        })),
      };
    }
    const overviewPath = /^\/pupils\/(\d+)\/overview$/.exec(path);
    if (overviewPath) {
      const id = Number(overviewPath[1]);
      const pupilLessons = lessons.filter(item => item.pupil_id === id);
      const pupilTasks = assignments.filter(item => item.pupil_id === id);
      const now = Math.floor(Date.now() / 1000);
      const recent = pupilLessons.filter(item => item.starts <= now && item.starts >= now - 30 * 24 * hour);
      const next = pupilLessons.filter(item => item.starts > now && item.response !== 'absent')
        .sort((a, b) => a.starts - b.starts)[0];
      return {
        next_lesson: next?.starts ?? null,
        move_requests: pupilLessons.filter(item => item.response === 'move' && !item.attendance).length,
        present: recent.filter(item => item.attendance === 'present').length,
        missed: recent.filter(item => item.attendance === 'missed').length,
        unmarked: recent.filter(item => !item.attendance).length,
        awaiting_submission: pupilTasks.filter(item => item.submitted_at === null).length,
        awaiting_review: pupilTasks.filter(item => item.submitted_at !== null && !item.review).length,
        returned: pupilTasks.filter(item => item.review === 'changes').length,
        remaining: packages.get(id)?.remaining ?? null,
      };
    }
    if ((path.startsWith('/week?') || path.startsWith('/calendar-load?')) && role === 'tutor') {
      const bounds = new URLSearchParams(path.slice(path.indexOf('?') + 1));
      const start = Date.parse(bounds.get('start')) / 1000;
      const end = Date.parse(bounds.get('end')) / 1000;
      const matching = lessons.filter(item => item.starts >= start && item.starts < end);
      if (path.startsWith('/calendar-load?')) {
        return [...new Set(matching.filter(item => item.response !== 'absent').map(item => item.starts))];
      }
      return matching
        .sort((a, b) => a.starts - b.starts)
        .map(item => ({ ...item, student_name: name(roster[item.pupil_id - 1]) }));
    }

    const [chatPath, chatQuery] = path.split('?');
    const thread = /^\/pupils\/(\d+)\/messages(?:\/(\d+)\/photo)?$/.exec(chatPath);
    if (thread) {
      const id = Number(thread[1]);
      if (role === 'parent' || id < 1 || id > roster.length || (role === 'student' && id !== 1)) {
        throw new Error('Этот чат недоступен.');
      }
      const entries = chatEntries(id);
      if (thread[2]) {
        const entry = entries.find(item => item.id === Number(thread[2]));
        if (!entry?.photo) throw new Error('Фото не найдено.');
        return { photo: entry.photo };
      }
      if (method === 'POST') {
        let entry = entries.find(item => item.sender === role && item.requestId === body.request_id);
        if (entry && (entry.text !== body.text || entry.homework)) throw new Error('Измени текст и отправь ещё раз.');
        if (!entry) {
          entry = { id: nextMessageId++, text: body.text, sent_at: Math.floor(Date.now() / 1000), sender: role, requestId: body.request_id };
          entries.push(entry);
        }
        return publicMessage(entry, role);
      }
      const params = new URLSearchParams(chatQuery);
      const before = params.get('before');
      const after = params.get('after');
      const matching = entries.filter(entry => before ? entry.id < Number(before) : !after || entry.id > Number(after));
      const page = after ? matching.slice(0, 50) : matching.slice(-50);
      return { messages: page.map(entry => publicMessage(entry, role)), has_more: matching.length > 50 };
    }

    const taskList = /^\/pupils\/(\d+)\/assignments$/.exec(path);
    if (taskList) {
      const pupil_id = Number(taskList[1]);
      if (method === 'POST' && role === 'tutor') {
        const task = { id: assignments.length + 1, pupil_id, ...body, submitted_at: null };
        assignments.unshift(task);
        notify(['student'], pupil_id, 'assignments', task.id, 'Репетитор выдал новое задание.');
        return summary(task);
      }
      if (method === 'GET') return assignments.filter(task => task.pupil_id === pupil_id).map(summary);
    }

    const chatWork = /^\/assignments\/(\d+)\/chat-photo$/.exec(path);
    if (chatWork && method === 'POST' && role === 'student') {
      const task = assignments.find(item => item.id === Number(chatWork[1]) && item.pupil_id === 1);
      if (!task) throw new Error('Задание не найдено.');
      const entries = chatEntries(task.pupil_id);
      const duplicate = entries.find(item => item.sender === 'student' && item.requestId === body.request_id);
      if (duplicate) {
        if (duplicate.homework?.assignment_id !== task.id || duplicate.photo !== body.photo) throw new Error('Вложение уже отправлено.');
        return publicMessage(duplicate, 'student');
      }
      if ((task.revision ?? 0) !== body.expected_revision || task.review === 'accepted') {
        const error = new Error('Задание изменилось. Выбери его снова и проверь состояние.');
        error.status = 409;
        throw error;
      }
      savePreviewPhoto(task, body.photo);
      const entry = {
        id: nextMessageId++, text: 'Фото домашней работы', sent_at: Math.floor(Date.now() / 1000),
        sender: 'student', requestId: body.request_id, photo: body.photo,
        homework: { assignment_id: task.id, title: task.title },
      };
      entries.push(entry);
      return publicMessage(entry, 'student');
    }

    const taskItem = /^\/assignments\/(\d+)\/(photo|review)$/.exec(path);
    if (taskItem) {
      const task = assignments.find(item => item.id === Number(taskItem[1]));
      if (task && (role === 'tutor' || task.pupil_id === 1)) {
        if (taskItem[2] === 'review' && method === 'PUT' && role === 'tutor' && task.submitted_at !== null) {
          if ((task.revision ?? 0) !== body.expected_revision) throw new Error('Работа обновилась. Открой задание ещё раз.');
          if (body.status === 'changes' && !body.feedback) throw new Error('Напиши ученику, что нужно исправить.');
          Object.assign(task, { revision: (task.revision ?? 0) + 1, review: body.status, feedback: body.feedback });
          notify(['student'], task.pupil_id, 'assignments', task.id,
            body.status === 'accepted' ? 'Репетитор принял работу.' : 'Репетитор вернул работу на доработку.');
          return summary(task);
        }
        if (method === 'PUT' && role === 'student') {
          savePreviewPhoto(task, body.photo);
          return summary(task);
        }
        if (method === 'GET' && role !== 'parent' && photos.has(task.id)) return { photo: photos.get(task.id) };
      }
    }

    const paymentPath = /^\/pupils\/(\d+)\/payments$/.exec(path);
    if (paymentPath) {
      const id = Number(paymentPath[1]);
      const rows = payments.get(id) || [];
      if (method === 'GET' && role !== 'student') return rows;
      if (role !== 'tutor' || method !== 'POST') throw Error('Нет доступа');
      const old = packages.get(id) || {paid:0,remaining:0,revision:0};
      if (old.revision !== body.revision) throw Error('Обновите данные пакета.');
      if (old.paid + body.lessons > 999) throw Error('В пакете может быть до 999 занятий.');
      const next = {paid:old.paid+body.lessons, remaining:old.remaining+body.lessons, revision:old.revision+1};
      packages.set(id,next);
      payments.set(id,[body,...rows].sort((a,b)=>b.paid_on.localeCompare(a.paid_on)));
      return next;
    }
    const packagePath = /^\/pupils\/(\d+)\/package$/.exec(path);
    if (packagePath) {
      const id = Number(packagePath[1]);
      let pack = packages.get(id) || { paid: null, remaining: null, revision: 0 };
      if (method === 'PUT' && role === 'tutor') {
        const low = body.remaining <= 1 && (pack.remaining === null || pack.remaining > 1);
        pack = { ...body, revision: pack.revision + 1 };
        packages.set(id, pack);
        if (low) notify(['student', 'parent'], id, 'package', null, 'Пора продлить пакет занятий.');
      }
      return { ...pack, details: pack.remaining !== null && pack.remaining <= 1 ? paymentDetails : '' };
    }

    const booking = /^\/pupils\/(\d+)\/lessons$/.exec(path);
    if (booking) {
      const id = Number(booking[1]);
      if (method === 'POST' && role === 'tutor') {
        const starts = bookingTime(body);
        const existing = lessons.find(entry => entry.pupil_id === id && entry.starts === starts);
        if (existing) return { ...existing };
        const added = lesson(id, starts);
        lessons.push(added);
        notify(['student', 'parent'], id, 'schedule', added.id, 'Репетитор назначил занятие.');
        return { ...added };
      }
      if (method === 'GET') {
        return lessons.filter(entry => entry.pupil_id === id).sort((a, b) => a.starts - b.starts).map(entry => ({ ...entry }));
      }
    }

    const change = /^\/lessons\/(\d+)(\/(response|attendance))?$/.exec(path);
    const entry = change && lessons.find(item => item.id === Number(change[1]));
    if (entry && change[3] === 'attendance' && method === 'PUT' && role === 'tutor') {
      if (body.expected_start !== entry.starts || entry.starts > Date.now() / 1000) {
        throw new Error('Отметка доступна с начала занятия.');
      }
      if (entry.attendance === body.status) return { ...entry };
      if (entry.attendance !== body.expected_status) throw new Error('Отметка уже обновилась.');
      entry.attendance = body.status;
      return { ...entry };
    }
    if (entry && method === 'PATCH' && role === 'tutor' && entry.response === 'move') {
      if (entry.attendance) throw new Error('Для этого занятия уже отмечена посещаемость.');
      const starts = bookingTime(body);
      if (lessons.some(item => item.id !== entry.id && item.pupil_id === entry.pupil_id && item.starts === starts)) {
        throw new Error('На это время уже назначено занятие для ученика.');
      }
      Object.assign(entry, { starts, response: null });
      notify(['student', 'parent'], entry.pupil_id, 'schedule', entry.id, 'Репетитор перенёс занятие.');
      return { ...entry };
    }
    if (entry && method === 'PUT' && role === 'parent' && entry.pupil_id === 1) {
      const remaining = entry.starts - Date.now() / 1000;
      if (body.expected_start !== entry.starts) throw new Error('Время занятия изменилось.');
      if (remaining <= 0 || (body.response === 'absent' && remaining < 24 * hour)) {
        throw new Error('Срок для этого ответа прошёл.');
      }
      entry.response = body.response;
      const message = { move: 'Родитель попросил перенести занятие.', absent: 'Родитель сообщил о пропуске.',
        confirmed: 'Родитель подтвердил посещение.' }[body.response];
      notify(['tutor'], entry.pupil_id, 'schedule', entry.id, message);
      return { ...entry };
    }
    throw new Error('Это действие доступно в рабочей версии.');
  }

  return {
    request,
    get role() { return role; },
    useRole(nextRole) {
      if (['tutor', 'student', 'parent'].includes(nextRole)) role = nextRole;
    },
  };
}
