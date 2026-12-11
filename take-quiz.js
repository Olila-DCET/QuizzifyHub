const urlParams = new URLSearchParams(window.location.search);
const quizId = urlParams.get('id');
const quizDetails = document.getElementById('quiz-details');
const quizForm = document.getElementById('quiz-form');
const submitBtn = document.getElementById('submit-btn');
const resultDiv = document.getElementById('quiz-result');
const backBtn = document.getElementById('back-btn');
const quizzes = JSON.parse(localStorage.getItem('quizzes') || '[]');
let quiz = quizzes.find(q => q.id === quizId);
const username = localStorage.getItem('username') || 'guest';
const quizResults = JSON.parse(localStorage.getItem('quizResults') || '[]');
let alreadyTaken = false;

if (backBtn) {
  backBtn.addEventListener('click', () => {
    window.location.href = 'dashboard.html';
  });
}

async function loadSharedQuiz(id) {
  const config = window.QUIZZIFY_SUPABASE_CONFIG;
  if (!config || !config.url || !config.publishableKey) {
    throw new Error('The shared quiz service is not configured.');
  }

  const projectUrl = new URL(config.url);
  if (projectUrl.protocol !== 'https:') {
    throw new Error('The Supabase project URL must use HTTPS.');
  }

  const params = new URLSearchParams({
    select: 'id,title,education_level,grade_level,course,subject,difficulty,question_type,questions,submitted_by',
    id: `eq.${id}`,
    status: 'eq.approved',
    limit: '1'
  });
  const response = await fetch(`${projectUrl.origin}/rest/v1/quiz_submissions?${params.toString()}`, {
    headers: { apikey: config.publishableKey }
  });
  if (!response.ok) {
    throw new Error(`Shared quiz request failed (${response.status}): ${await response.text()}`);
  }

  const submissions = await response.json();
  if (!Array.isArray(submissions)) {
    throw new Error('The shared quiz service returned an unexpected response.');
  }
  const submission = submissions[0];
  if (!submission) return null;

  return {
    id: submission.id,
    title: submission.title,
    grade: submission.grade_level || submission.course,
    educationLevel: submission.education_level,
    course: submission.course,
    subject: submission.subject,
    difficulty: submission.difficulty,
    type: submission.question_type,
    createdBy: submission.submitted_by,
    questions: submission.questions.map((question) => ({
      ...question,
      type: submission.question_type
    }))
  };
}

function renderQuizQuestions() {
  quiz.questions.forEach((q, i) => {
    const questionType = q.type || quiz.type;
    const div = document.createElement('div');
    div.className = 'quiz-question';
    const questionTitle = document.createElement('p');
    questionTitle.className = 'quiz-question-title';
    const questionNumber = document.createElement('span');
    questionNumber.className = 'quiz-number';
    questionNumber.textContent = String(i + 1);
    const questionText = document.createElement('span');
    questionText.textContent = q.questionText;
    questionTitle.append(questionNumber, questionText);
    div.appendChild(questionTitle);

    if (questionType === 'multiple') {
      q.options.forEach((opt, j) => {
        const optionLetter = String.fromCharCode(65 + j);
        const label = document.createElement('label');
        label.className = 'quiz-option';
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = `q${i}`;
        input.value = optionLetter;
        input.required = true;
        const optionText = document.createElement('span');
        optionText.textContent = `${optionLetter}: ${opt}`;
        label.append(input, optionText);
        div.appendChild(label);
      });
    } else {
      const input = document.createElement('input');
      input.className = 'quiz-short-answer';
      input.type = 'text';
      input.name = `q${i}`;
      input.placeholder = 'Type your answer here';
      input.setAttribute('aria-label', `Answer to question ${i + 1}`);
      input.required = true;
      div.appendChild(input);
    }

    quizForm.appendChild(div);
  });
}

async function initializeQuiz() {
  if (!quizId) {
    quizDetails.textContent = 'Quiz not found or has no questions. Please use a valid link.';
    submitBtn.style.display = 'none';
    return;
  }

  if (!quiz) {
    try {
      quiz = await loadSharedQuiz(quizId);
    } catch (error) {
      quizDetails.textContent = error.message;
      submitBtn.style.display = 'none';
      return;
    }
  }

  if (!quiz || !quiz.questions || !quiz.questions.length) {
    quizDetails.textContent = 'Quiz not found or has no questions. Please use a valid link.';
    submitBtn.style.display = 'none';
    return;
  }

  alreadyTaken = quizResults.some((result) => result.quizId === quizId && result.username === username);
  renderQuizDetails();
  if (alreadyTaken) {
    const message = document.createElement('p');
    message.className = 'quiz-notice';
    message.textContent = 'You have already taken this quiz.';
    quizDetails.appendChild(message);
    submitBtn.style.display = 'none';
    return;
  }

  renderQuizQuestions();
  submitBtn.disabled = false;
}

function renderQuizDetails() {
  const title = document.createElement('h2');
  title.textContent = quiz.title;
  const metadata = document.createElement('div');
  metadata.className = 'quiz-metadata';
  const questionTypes = new Set(quiz.questions.map((question) => question.type || quiz.type));
  const questionTypeLabel = questionTypes.size > 1
    ? 'Mixed question types'
    : questionTypes.has('multiple') ? 'Multiple choice' : 'Short answer';

  [
    quiz.educationLevel === 'college'
      ? `Course: ${quiz.course}`
      : quiz.grade,
    quiz.subject,
    quiz.difficulty ? `Difficulty: ${quiz.difficulty.charAt(0).toUpperCase()}${quiz.difficulty.slice(1)}` : null,
    questionTypeLabel
  ].filter(Boolean).forEach((value) => {
    const item = document.createElement('span');
    item.className = 'quiz-meta-item';
    item.textContent = value;
    metadata.appendChild(item);
  });

  quizDetails.append(title, metadata);
}

quizForm.addEventListener('submit', (e) => {
  e.preventDefault();

  if (!quiz || !quiz.questions) return;

  if (alreadyTaken) {
    resultDiv.textContent = 'You have already taken this quiz.';
    return;
  }

  const formData = new FormData(quizForm);
  let score = 0;

  quiz.questions.forEach((q, i) => {
    const questionType = q.type || quiz.type;
    const answer = (formData.get(`q${i}`) || '').trim();
    const correct = q.answer.trim();

    const isCorrect = questionType === 'multiple'
      ? answer.toUpperCase() === correct.toUpperCase()
      : answer.toLowerCase() === correct.toLowerCase();

    if (isCorrect) score++;
  });

  resultDiv.replaceChildren();
  const scoreHeading = document.createElement('h3');
  scoreHeading.textContent = `Your score: ${score} / ${quiz.questions.length}`;
  resultDiv.appendChild(scoreHeading);

  quiz.questions.forEach((q, i) => {
    const questionType = q.type || quiz.type;
    const userAnswer = (formData.get(`q${i}`) || 'None').trim();
    const correctAnswer = q.answer;
    const isCorrect = questionType === 'multiple'
      ? userAnswer.toUpperCase() === correctAnswer.toUpperCase()
      : userAnswer.toLowerCase() === correctAnswer.toLowerCase();

    const answerResult = document.createElement('p');
    answerResult.className = isCorrect ? 'correct' : 'incorrect';
    answerResult.textContent = `Q${i + 1}: Your answer: ${userAnswer} | Correct answer: ${correctAnswer}`;
    resultDiv.appendChild(answerResult);
  });

  quizResults.push({
    quizId,
    username,
    title: quiz.title,
    subject: quiz.subject,
    grade: quiz.grade,
    difficulty: quiz.difficulty || null,
    score,
    total: quiz.questions.length,
    date: Date.now()
  });
  localStorage.setItem('quizResults', JSON.stringify(quizResults));

  submitBtn.disabled = true;
  submitBtn.textContent = "Quiz Taken";
});

void initializeQuiz();
