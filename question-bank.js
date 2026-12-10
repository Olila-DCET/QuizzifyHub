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
  const isCollege = questionBankLevel.value === 'college';
  questionBankGradeField.hidden = isCollege;
  questionBankGrade.disabled = isCollege;
  questionBankCourseField.hidden = !isCollege;
  questionBankCourse.required = isCollege;
  questionBankCourse.disabled = !isCollege;
  questionBankSubjectField.hidden = isCollege;
  questionBankSubject.required = !isCollege;
  questionBankSubject.disabled = isCollege;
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

function buildQuestionBankUrl(config) {
  const params = new URLSearchParams({
    select: 'id,education_level,curriculum,grade_level,course,subject,topic,learning_competency,quarter,question_type,question_text,options,answer,explanation,source_title,source_url,license,attribution',
    is_published: 'eq.true',
    education_level: `eq.${questionBankLevel.value}`,
    question_type: `eq.${questionBankType.value}`,
    order: 'subject.asc,created_at.asc',
    limit: '50'
  });

  if (questionBankLevel.value === 'k12') {
    params.set('grade_level', `eq.${questionBankGrade.value}`);
    params.set('subject', `eq.${questionBankSubject.value.trim()}`);
  } else {
    params.set('course', `eq.${questionBankCourse.value.trim()}`);
  }

  return `${config.url}/rest/v1/question_bank?${params.toString()}`;
}

questionBankLevel.addEventListener('change', syncQuestionBankFields);
syncQuestionBankFields();

questionBankForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  questionBankResults.replaceChildren();
  questionBankStart.hidden = true;
  questionBankStart.disabled = true;
  loadedQuestions = [];
  setQuestionBankStatus('Searching the shared question bank...', false);

  try {
    const config = getSupabaseConfig();
    const response = await fetch(buildQuestionBankUrl(config), {
      headers: {
        apikey: config.publishableKey
      }
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Question bank request failed (${response.status}): ${detail}`);
    }

    const questions = await response.json();
    if (!Array.isArray(questions)) {
      throw new Error('The question bank returned an unexpected response.');
    }

    if (questions.length === 0) {
      setQuestionBankStatus('No published questions match those filters yet.', false);
      return;
    }

    loadedQuestions = questions;
    const fragment = document.createDocumentFragment();
    questions.forEach((question, index) => {
      fragment.appendChild(renderQuestion(question, index));
    });
    questionBankResults.appendChild(fragment);
    questionBankStart.hidden = false;
    questionBankStart.disabled = false;
    setQuestionBankStatus(`${questions.length} question${questions.length === 1 ? '' : 's'} found. Answers are hidden until you submit the practice quiz.`, false);
  } catch (error) {
    setQuestionBankStatus(error.message, true);
  }
});

questionBankStart.addEventListener('click', () => {
  if (loadedQuestions.length === 0) {
    setQuestionBankStatus('Find questions before starting a practice quiz.', true);
    return;
  }

  try {
    const levelName = questionBankLevel.value === 'k12'
      ? questionBankGrade.value
      : questionBankCourse.value.trim();
    const quiz = {
      id: `bank_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      title: `${questionBankSubject.value.trim()} Practice`,
      grade: levelName,
      educationLevel: questionBankLevel.value,
      course: questionBankLevel.value === 'college' ? levelName : null,
      subject: questionBankSubject.value.trim(),
      type: questionBankType.value,
      questions: loadedQuestions.map((question) => ({
        questionText: question.question_text,
        options: question.options,
        answer: question.answer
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
