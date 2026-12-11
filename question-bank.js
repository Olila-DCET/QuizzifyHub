const questionBankForm = document.getElementById('question-bank-filters');
const questionBankLevel = document.getElementById('question-bank-level');
const questionBankGrade = document.getElementById('question-bank-grade');
const questionBankGradeField = document.getElementById('question-bank-grade-field');
const questionBankSubjectField = document.getElementById('question-bank-subject-field');
const questionBankSubject = document.getElementById('question-bank-subject');
const questionBankType = document.getElementById('question-bank-type');
const questionBankStatus = document.getElementById('question-bank-status');
const questionBankResults = document.getElementById('question-bank-results');
const questionBankActiveFilters = document.getElementById('question-bank-active-filters');
const questionBankStart = document.getElementById('question-bank-start');

const QUESTION_BANK_SUBJECTS = ['Science', 'Filipino', 'English', 'ESP', 'Math', 'MAPEH', 'TLE'];
let loadedQuestions = [];
let questionBankLoadVersion = 0;

function setQuestionBankStatus(message, isError) {
  questionBankStatus.textContent = message;
  questionBankStatus.classList.toggle('is-error', Boolean(isError));
}

function syncQuestionBankFields() {
  const isK12 = questionBankLevel.value === 'k12';
  questionBankGradeField.hidden = !isK12;
  questionBankGrade.disabled = !isK12;
  questionBankSubjectField.hidden = false;
  questionBankSubject.required = true;
  questionBankSubject.disabled = false;
}

function getSupabaseConfig() {
  const config = window.QUIZZIFY_SUPABASE_CONFIG;
  if (!config || !config.url || !config.publishableKey) {
    throw new Error('Add your Supabase project URL and publishable key to supabase-config.js to connect the shared question bank.');
  }

  let projectUrl;
  try {
    projectUrl = new URL(config.url);
  } catch {
    throw new Error('The Supabase project URL in supabase-config.js is invalid.');
  }

  if (projectUrl.protocol !== 'https:') {
    throw new Error('The Supabase project URL must use HTTPS.');
  }

  return {
    url: projectUrl.origin,
    publishableKey: config.publishableKey
  };
}

function renderQuestion(question, index) {
  const card = document.createElement('article');
  card.className = 'question-bank-card';

  const heading = document.createElement('h3');
  heading.textContent = `Question ${index + 1}`;
  const prompt = document.createElement('p');
  prompt.className = 'question-bank-prompt';
  prompt.textContent = question.question_text;
  card.append(heading, prompt);

  const context = document.createElement('p');
  context.className = 'question-bank-context';
  context.textContent = [question.subject, question.topic]
    .filter(Boolean)
    .join(' · ');
  card.insertBefore(context, prompt);

  if (question.question_type === 'multiple' && Array.isArray(question.options)) {
    const options = document.createElement('ul');
    options.className = 'question-bank-options';
    question.options.forEach((option, optionIndex) => {
      const item = document.createElement('li');
      item.textContent = `${String.fromCharCode(65 + optionIndex)}. ${option}`;
      options.appendChild(item);
    });
    card.appendChild(options);
  }

  const source = document.createElement('p');
  source.className = 'question-bank-source';
  source.textContent = `${question.source_title} · ${question.license}`;
  const sourceLink = document.createElement('a');
  sourceLink.href = question.source_url;
  sourceLink.target = '_blank';
  sourceLink.rel = 'noopener noreferrer';
  sourceLink.textContent = 'License details';
  const attribution = document.createElement('p');
  attribution.className = 'question-bank-attribution';
  attribution.textContent = question.attribution;
  card.append(source, sourceLink, attribution);

  return card;
}

function groupQuestionsByTopic(questions) {
  const groups = new Map();
  questions.forEach((question) => {
    const context = [
      question.grade_level || question.course || (question.education_level === 'college' ? 'College' : ''),
      question.subject
    ].filter(Boolean).join(' · ') || 'General';
    const topic = question.topic || 'Other questions';
    const key = `${context}\u0000${topic}\u0000${question.quiz_submission_id || ''}`;
    if (!groups.has(key)) {
      groups.set(key, { context, topic, questions: [] });
    }
    groups.get(key).questions.push(question);
  });
  return [...groups.values()].sort((first, second) =>
    first.topic.localeCompare(second.topic) || first.context.localeCompare(second.context)
  );
}

function renderTopicCard(group) {
  const card = document.createElement('article');
  card.className = 'question-topic-card';

  const header = document.createElement('div');
  header.className = 'question-topic-heading';
  const details = document.createElement('div');
  details.className = 'question-topic-info';
  const title = document.createElement('span');
  title.className = 'question-topic-title';
  title.textContent = group.topic;
  const context = document.createElement('span');
  context.className = 'question-topic-context';
  context.textContent = group.context;
  const count = document.createElement('span');
  count.className = 'question-topic-count';
  count.textContent = `${group.questions.length} question${group.questions.length === 1 ? '' : 's'}`;
  const difficulties = [...new Set(group.questions.map((question) => question.difficulty).filter(Boolean))];
  if (difficulties.length) {
    const difficulty = document.createElement('span');
    difficulty.className = 'question-topic-difficulty';
    difficulty.textContent = `Difficulty: ${difficulties.map((value) =>
      value.charAt(0).toUpperCase() + value.slice(1)
    ).join(', ')}`;
    details.append(title, context, count, difficulty);
  } else {
    details.append(title, context, count);
  }
  const takeTopicButton = document.createElement('button');
  takeTopicButton.type = 'button';
  takeTopicButton.className = 'btn btn-primary question-topic-start';
  takeTopicButton.textContent = 'Take this topic';
  takeTopicButton.addEventListener('click', () => {
    startPracticeQuiz(group.questions, group.topic);
  });
  header.append(details, takeTopicButton);

  const preview = document.createElement('details');
  preview.className = 'question-topic-preview';
  const previewSummary = document.createElement('summary');
  previewSummary.textContent = `Preview ${group.questions.length} question${group.questions.length === 1 ? '' : 's'}`;

  const questionList = document.createElement('div');
  questionList.className = 'question-topic-questions';
  group.questions.forEach((question, index) => {
    questionList.appendChild(renderQuestion(question, index));
  });

  preview.append(previewSummary, questionList);
  card.append(header, preview);
  return card;
}

function updateActiveFilters() {
  const filters = [];
  const levelLabels = { k12: 'K-12', college: 'College' };
  const filterLabels = {
    education: ['Education level', questionBankLevel],
    grade: ['Grade', questionBankGrade],
    subject: ['Subject', questionBankSubject],
    type: ['Question type', questionBankType]
  };

  if (questionBankLevel.value !== 'all') {
    filters.push({
      key: 'education',
      text: `Education level: ${levelLabels[questionBankLevel.value]}`
    });
  }
  if (questionBankLevel.value === 'k12') {
    if (questionBankGrade.value !== 'all') {
      filters.push({ key: 'grade', text: `Grade: ${questionBankGrade.value}` });
    }
  }
  if (questionBankSubject.value !== 'all') {
    filters.push({ key: 'subject', text: `Subject: ${questionBankSubject.value}` });
  }
  if (questionBankType.value !== 'all') {
    const typeLabel = questionBankType.options[questionBankType.selectedIndex].textContent;
    filters.push({ key: 'type', text: `Question type: ${typeLabel}` });
  }

  questionBankActiveFilters.replaceChildren();
  filters.forEach(({ key, text }) => {
    const chip = document.createElement('span');
    chip.className = 'active-filter-chip';
    const label = document.createElement('span');
    label.textContent = text;
    const removeButton = document.createElement('button');
    removeButton.type = 'button';
    removeButton.className = 'remove-filter-btn';
    removeButton.setAttribute('aria-label', `Remove ${filterLabels[key][0]} filter`);
    removeButton.textContent = '×';
    removeButton.addEventListener('click', async () => {
      filterLabels[key][1].value = 'all';
      if (key === 'education') {
        questionBankGrade.value = 'all';
        questionBankSubject.value = 'all';
        syncQuestionBankFields();
      }
      updateActiveFilters();
      await loadQuestionBank();
    });
    chip.append(label, removeButton);
    questionBankActiveFilters.appendChild(chip);
  });
}

function buildQuestionBankUrl(config, offset) {
  const params = new URLSearchParams({
    select: 'id,education_level,curriculum,grade_level,course,subject,topic,learning_competency,quarter,question_type,question_text,options,answer,explanation,source_title,source_url,license,attribution',
    is_published: 'eq.true',
    order: 'subject.asc,created_at.asc,id.asc',
    limit: '500',
    offset: String(offset)
  });

  if (questionBankLevel.value !== 'all') {
    params.set('education_level', `eq.${questionBankLevel.value}`);
  }
  if (questionBankLevel.value === 'k12') {
    if (questionBankGrade.value !== 'all') {
      params.set('grade_level', `eq.${questionBankGrade.value}`);
    }
  }
  if (questionBankSubject.value !== 'all') {
    params.set('subject', `eq.${questionBankSubject.value.trim()}`);
  } else {
    params.set('subject', `in.(${QUESTION_BANK_SUBJECTS.join(',')})`);
  }
  if (questionBankType.value !== 'all') {
    params.set('question_type', `eq.${questionBankType.value}`);
  }

  return `${config.url}/rest/v1/question_bank?${params.toString()}`;
}

function buildApprovedQuizUrl(config, offset) {
  const params = new URLSearchParams({
    select: 'id,title,education_level,grade_level,course,subject,difficulty,question_type,questions,submitted_by',
    status: 'eq.approved',
    order: 'created_at.asc,id.asc',
    limit: '500',
    offset: String(offset)
  });

  if (questionBankLevel.value !== 'all') {
    params.set('education_level', `eq.${questionBankLevel.value}`);
  }
  if (questionBankLevel.value === 'k12') {
    if (questionBankGrade.value !== 'all') {
      params.set('grade_level', `eq.${questionBankGrade.value}`);
    }
  }
  if (questionBankSubject.value !== 'all') {
    params.set('subject', `eq.${questionBankSubject.value.trim()}`);
  } else {
    params.set('subject', `in.(${QUESTION_BANK_SUBJECTS.join(',')})`);
  }

  if (questionBankType.value !== 'all') {
    params.set('question_type', `eq.${questionBankType.value}`);
  }

  return `${config.url}/rest/v1/quiz_submissions?${params.toString()}`;
}

function getResponseTotalCount(response, resourceName) {
  const contentRange = response.headers.get('content-range');
  const match = contentRange && contentRange.match(/\/(\d+)$/);
  if (!match || !Number.isSafeInteger(Number(match[1]))) {
    throw new Error(`${resourceName} response did not include a valid total count.`);
  }
  return Number(match[1]);
}

async function fetchQuestionRows(config) {
  const questions = [];
  let offset = 0;
  while (true) {
    const response = await fetch(buildQuestionBankUrl(config, offset), {
      headers: {
        apikey: config.publishableKey,
        Prefer: 'count=exact'
      }
    });

    if (!response.ok) {
      throw new Error(`Question bank request failed (${response.status}): ${await response.text()}`);
    }

    const totalCount = getResponseTotalCount(response, 'Question bank');
    const page = await response.json();
    if (!Array.isArray(page)) {
      throw new Error('The question bank returned an unexpected response.');
    }
    questions.push(...page);
    offset += page.length;
    if (offset >= totalCount) break;
    if (page.length === 0) {
      throw new Error('The question bank returned an empty page before all rows were loaded.');
    }
  }

  return questions;
}

async function fetchApprovedCommunityQuestions(config) {
  const submissions = [];
  let offset = 0;
  while (true) {
    const response = await fetch(buildApprovedQuizUrl(config, offset), {
      headers: {
        apikey: config.publishableKey,
        Prefer: 'count=exact'
      }
    });

    if (!response.ok) {
      throw new Error(`Community quiz bank request failed (${response.status}): ${await response.text()}`);
    }

    const totalCount = getResponseTotalCount(response, 'Community quiz bank');
    const page = await response.json();
    if (!Array.isArray(page)) {
      throw new Error('The community quiz bank returned an unexpected response.');
    }
    submissions.push(...page);
    offset += page.length;
    if (offset >= totalCount) break;
    if (page.length === 0) {
      throw new Error('The community quiz bank returned an empty page before all rows were loaded.');
    }
  }

  return submissions.flatMap((submission) => submission.questions.map((question, index) => ({
    id: `${submission.id}_${index}`,
    quiz_submission_id: submission.id,
    education_level: submission.education_level,
    curriculum: submission.education_level === 'college' ? 'ph-ched-ge' : 'ph-deped-k12',
    grade_level: submission.grade_level,
    course: submission.course,
    subject: submission.subject,
    topic: submission.title,
    question_type: submission.question_type,
    question_text: question.questionText,
    options: question.options || [],
    answer: question.answer,
    explanation: question.explanation || '',
    difficulty: submission.difficulty,
    source_title: `Community quiz: ${submission.title}`,
    source_url: 'https://creativecommons.org/licenses/by/4.0/',
    license: 'CC BY 4.0',
    attribution: `Contributed by ${submission.submitted_by} under CC BY 4.0.`
  })));
}

questionBankLevel.addEventListener('change', () => {
  questionBankGrade.value = 'all';
  questionBankSubject.value = 'all';
  syncQuestionBankFields();
});
questionBankForm.addEventListener('change', updateActiveFilters);
syncQuestionBankFields();
updateActiveFilters();

async function loadQuestionBank() {
  const loadVersion = ++questionBankLoadVersion;
  questionBankResults.replaceChildren();
  questionBankStart.hidden = true;
  questionBankStart.disabled = true;
  loadedQuestions = [];
  setQuestionBankStatus('Loading published questions...', false);

  try {
    const config = getSupabaseConfig();
    const [questionResult, communityResult] = await Promise.allSettled([
      fetchQuestionRows(config),
      fetchApprovedCommunityQuestions(config)
    ]);
    if (loadVersion !== questionBankLoadVersion) return;
    if (questionResult.status === 'rejected') throw questionResult.reason;

    const questions = questionResult.value;
    const communityQuestions = communityResult.status === 'fulfilled'
      ? communityResult.value
      : [];
    communityQuestions.forEach((question) => {
      const filterValues = question.education_level === 'k12'
        ? [[questionBankGrade, question.grade_level], [questionBankSubject, question.subject]]
        : [[questionBankSubject, question.subject]];
      filterValues.forEach(([filter, value]) => {
        if (value && !Array.from(filter.options).some((option) => option.value === value)) {
          const option = document.createElement('option');
          option.value = value;
          option.textContent = value;
          filter.appendChild(option);
        }
      });
    });
    questions.push(...communityQuestions);

    if (questions.length === 0) {
      const communityWarning = communityResult.status === 'rejected'
        ? ` Community quizzes are unavailable: ${communityResult.reason.message}`
        : '';
      setQuestionBankStatus(`No published questions are available yet.${communityWarning}`, communityResult.status === 'rejected');
      return;
    }

    loadedQuestions = questions;
    const fragment = document.createDocumentFragment();
    const topicGroups = groupQuestionsByTopic(questions);
    topicGroups.forEach((group) => {
      fragment.appendChild(renderTopicCard(group));
    });
    questionBankResults.appendChild(fragment);
    questionBankStart.hidden = false;
    questionBankStart.disabled = false;
    const communityWarning = communityResult.status === 'rejected'
      ? ` Community quizzes are unavailable: ${communityResult.reason.message}`
      : '';
    setQuestionBankStatus(
      `${questions.length} published question${questions.length === 1 ? '' : 's'} across ${topicGroups.length} topic${topicGroups.length === 1 ? '' : 's'}. Choose a topic to start or preview its questions.${communityWarning}`,
      communityResult.status === 'rejected'
    );
  } catch (error) {
    if (loadVersion === questionBankLoadVersion) {
      setQuestionBankStatus(error.message, true);
    }
  }
}

questionBankForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  await loadQuestionBank();
});

loadQuestionBank();

function startPracticeQuiz(questions, title) {
  if (questions.length === 0) {
    setQuestionBankStatus('Choose a topic or load questions before starting a practice quiz.', true);
    return;
  }

  try {
    const educationLevels = [...new Set(questions.map((question) => question.education_level))];
    const grades = [...new Set(questions.map((question) => question.grade_level).filter(Boolean))];
    const courses = [...new Set(questions.map((question) => question.course).filter(Boolean))];
    const subjects = [...new Set(questions.map((question) => question.subject).filter(Boolean))];
    const types = [...new Set(questions.map((question) => question.question_type))];
    const grade = educationLevels.length > 1
      ? 'Mixed levels'
      : grades.length === 1 ? grades[0] : grades.length > 1 ? 'Multiple grades' : courses[0] || 'College';
    const quiz = {
      id: `bank_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      title,
      grade,
      educationLevel: educationLevels.length === 1 ? educationLevels[0] : 'all',
      course: courses.length === 1 ? courses[0] : null,
      subject: subjects.length === 1 ? subjects[0] : 'Mixed subjects',
      type: types.length === 1 ? types[0] : 'multiple',
      difficulty: [...new Set(questions.map((question) => question.difficulty).filter(Boolean))].join(', ') || null,
      createdBy: localStorage.getItem('username') || 'guest',
      questions: questions.map((question) => ({
        questionText: question.question_text,
        options: question.options,
        answer: question.answer,
        type: question.question_type
      }))
    };

    const quizzes = JSON.parse(localStorage.getItem('quizzes') || '[]');
    if (!Array.isArray(quizzes)) {
      throw new Error('Saved quizzes data is not a valid list. Clear the corrupted quizzes entry before continuing.');
    }

    quizzes.push(quiz);
    localStorage.setItem('quizzes', JSON.stringify(quizzes));
    window.location.href = `take-quiz.html?id=${encodeURIComponent(quiz.id)}`;
  } catch (error) {
    setQuestionBankStatus(error.message, true);
  }
}

questionBankStart.addEventListener('click', () => {
  startPracticeQuiz(loadedQuestions, 'Question Bank Practice');
});
