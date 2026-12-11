const questionBankForm = document.getElementById('question-bank-filters');
const questionBankLevel = document.getElementById('question-bank-level');
const questionBankGrade = document.getElementById('question-bank-grade');
const questionBankCourse = document.getElementById('question-bank-course');
const questionBankGradeField = document.getElementById('question-bank-grade-field');
const questionBankCourseField = document.getElementById('question-bank-course-field');
const questionBankSubjectField = document.getElementById('question-bank-subject-field');
const questionBankSubject = document.getElementById('question-bank-subject');
const questionBankType = document.getElementById('question-bank-type');
const questionBankStatus = document.getElementById('question-bank-status');
const questionBankResults = document.getElementById('question-bank-results');
const questionBankStart = document.getElementById('question-bank-start');

let loadedQuestions = [];

function setQuestionBankStatus(message, isError) {
  questionBankStatus.textContent = message;
  questionBankStatus.classList.toggle('is-error', Boolean(isError));
}

function syncQuestionBankFields() {
  const isK12 = questionBankLevel.value === 'k12';
  const isCollege = questionBankLevel.value === 'college';
  questionBankGradeField.hidden = !isK12;
  questionBankGrade.disabled = !isK12;
  questionBankCourseField.hidden = !isCollege;
  questionBankCourse.required = isCollege;
  questionBankCourse.disabled = !isCollege;
  questionBankSubjectField.hidden = !isK12;
  questionBankSubject.required = isK12;
  questionBankSubject.disabled = !isK12;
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
  context.textContent = [question.course || question.subject, question.topic]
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
  sourceLink.textContent = 'View source';
  const attribution = document.createElement('p');
  attribution.className = 'question-bank-attribution';
  attribution.textContent = question.attribution;
  card.append(source, sourceLink, attribution);

  return card;
}

function groupQuestionsByTopic(questions) {
  const groups = new Map();
  questions.forEach((question) => {
    const context = question.course || question.subject || 'General';
    const topic = question.topic || 'Other questions';
    const key = `${context}\u0000${topic}`;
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
  const card = document.createElement('details');
  card.className = 'question-topic-card';

  const summary = document.createElement('summary');
  const title = document.createElement('span');
  title.className = 'question-topic-title';
  title.textContent = group.topic;
  const context = document.createElement('span');
  context.className = 'question-topic-context';
  context.textContent = group.context;
  const count = document.createElement('span');
  count.className = 'question-topic-count';
  count.textContent = `${group.questions.length} question${group.questions.length === 1 ? '' : 's'}`;
  summary.append(title, context, count);

  const questionList = document.createElement('div');
  questionList.className = 'question-topic-questions';
  group.questions.forEach((question, index) => {
    questionList.appendChild(renderQuestion(question, index));
  });

  card.append(summary, questionList);
  return card;
}

function buildQuestionBankUrl(config) {
  const params = new URLSearchParams({
    select: 'id,education_level,curriculum,grade_level,course,subject,topic,learning_competency,quarter,question_type,question_text,options,answer,explanation,source_title,source_url,license,attribution',
    is_published: 'eq.true',
    order: 'subject.asc,created_at.asc',
    limit: '500'
  });

  if (questionBankLevel.value !== 'all') {
    params.set('education_level', `eq.${questionBankLevel.value}`);
  }
  if (questionBankLevel.value === 'k12') {
    if (questionBankGrade.value !== 'all') {
      params.set('grade_level', `eq.${questionBankGrade.value}`);
    }
    if (questionBankSubject.value !== 'all') {
      params.set('subject', `eq.${questionBankSubject.value.trim()}`);
    }
  } else if (questionBankLevel.value === 'college' && questionBankCourse.value !== 'all') {
    params.set('course', `eq.${questionBankCourse.value.trim()}`);
  }
  if (questionBankType.value !== 'all') {
    params.set('question_type', `eq.${questionBankType.value}`);
  }

  return `${config.url}/rest/v1/question_bank?${params.toString()}`;
}

questionBankLevel.addEventListener('change', syncQuestionBankFields);
syncQuestionBankFields();

async function loadQuestionBank() {
  questionBankResults.replaceChildren();
  questionBankStart.hidden = true;
  questionBankStart.disabled = true;
  loadedQuestions = [];
  setQuestionBankStatus('Loading published questions...', false);

  try {
    const config = getSupabaseConfig();
    const questions = [];
    let offset = 0;
    let page;
    do {
      const response = await fetch(buildQuestionBankUrl(config), {
        headers: {
          apikey: config.publishableKey,
          Range: `${offset}-${offset + 499}`
        }
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(`Question bank request failed (${response.status}): ${detail}`);
      }

      page = await response.json();
      if (!Array.isArray(page)) {
        throw new Error('The question bank returned an unexpected response.');
      }
      questions.push(...page);
      offset += page.length;
    } while (page.length === 500);

    if (questions.length === 0) {
      setQuestionBankStatus('No published questions are available yet.', false);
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
    setQuestionBankStatus(
      `${questions.length} published question${questions.length === 1 ? '' : 's'} across ${topicGroups.length} topic${topicGroups.length === 1 ? '' : 's'}. Expand a topic to browse its questions.`,
      false
    );
  } catch (error) {
    setQuestionBankStatus(error.message, true);
  }
}

questionBankForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  await loadQuestionBank();
});

loadQuestionBank();

questionBankStart.addEventListener('click', () => {
  if (loadedQuestions.length === 0) {
    setQuestionBankStatus('Find questions before starting a practice quiz.', true);
    return;
  }

  try {
    const quiz = {
      id: `bank_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      title: 'Question Bank Practice',
      grade: 'Mixed levels',
      educationLevel: 'all',
      course: null,
      subject: 'Mixed subjects',
      type: 'multiple',
      questions: loadedQuestions.map((question) => ({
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
});
