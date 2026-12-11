const usernameDisplay = document.getElementById('username-display');
const logoutBtn = document.getElementById('logout-btn');
const availableQuizContainer = document.getElementById('quiz-container');
const myQuizContainer = document.getElementById('my-quiz-container');
const resultsContainer = document.getElementById('results-container');

function getCurrentUsername() {
  return localStorage.getItem('username') || 'guest';
}

function renderQuizCollection(container, entries, emptyMessage) {
  container.replaceChildren();
  const subjectMap = new Map();
  entries.forEach((entry) => {
    const quiz = entry.quiz;
    if (!quiz.questions || !quiz.questions.length) return;

    const subject = quiz.subject || 'Other';
    if (!subjectMap.has(subject)) {
      subjectMap.set(subject, { subject, quizzes: [] });
    }
    subjectMap.get(subject).quizzes.push(entry);
  });

  if (subjectMap.size === 0) {
    const message = document.createElement('p');
    message.textContent = emptyMessage;
    container.appendChild(message);
    return;
  }

  subjectMap.forEach(({ subject, quizzes }) => {
    const category = document.createElement('div');
    category.className = 'quiz-category';
    const heading = document.createElement('h4');
    heading.textContent = subject;
    const quizItems = document.createElement('div');
    quizItems.className = 'quiz-items';
    category.append(heading, quizItems);
    container.appendChild(category);

    quizzes.forEach(({ quiz, pending }) => {
      const card = document.createElement('article');
      card.className = 'quiz-card';
      const title = document.createElement('strong');
      title.textContent = quiz.title;
      const grade = document.createElement('span');
      grade.className = 'quiz-grade';
      grade.textContent = quiz.educationLevel === 'college'
        ? `Course: ${quiz.course}`
        : `Grade Level: ${quiz.grade}`;
      card.append(title, grade);
      if (quiz.difficulty) {
        const difficulty = document.createElement('span');
        difficulty.className = 'quiz-difficulty';
        difficulty.textContent = `Difficulty: ${quiz.difficulty.charAt(0).toUpperCase()}${quiz.difficulty.slice(1)}`;
        card.appendChild(difficulty);
      }
      const questionCount = document.createElement('span');
      questionCount.className = 'quiz-grade';
      questionCount.textContent = `${quiz.questions.length} questions`;
      card.appendChild(questionCount);

      if (pending) {
        const status = document.createElement('p');
        status.className = 'quiz-status is-pending';
        status.textContent = 'Pending admin approval';
        card.appendChild(status);
      } else {
        const takeQuizButton = document.createElement('a');
        takeQuizButton.className = 'btn-take-quiz';
        takeQuizButton.href = `take-quiz.html?id=${encodeURIComponent(quiz.id)}`;
        takeQuizButton.textContent = 'Take Quiz';
        card.appendChild(takeQuizButton);
      }

      quizItems.appendChild(card);
    });
  });
}

function getSharedQuizSupabaseConfig() {
  const config = window.QUIZZIFY_SUPABASE_CONFIG;
  if (!config || !config.url || !config.publishableKey) {
    throw new Error('The shared quiz service is not configured.');
  }
  const projectUrl = new URL(config.url);
  if (projectUrl.protocol !== 'https:') {
    throw new Error('The Supabase project URL must use HTTPS.');
  }
  return { url: projectUrl.origin, publishableKey: config.publishableKey };
}

async function loadApprovedCommunityQuizzes() {
  const config = getSharedQuizSupabaseConfig();
  const quizzes = [];
  let offset = 0;
  let page;
  do {
    const params = new URLSearchParams({
      select: 'id,title,education_level,grade_level,course,subject,difficulty,question_type,questions,submitted_by',
      status: 'eq.approved',
      order: 'created_at.desc,id.desc',
      limit: '500'
    });
    const response = await fetch(`${config.url}/rest/v1/quiz_submissions?${params.toString()}`, {
      headers: {
        apikey: config.publishableKey,
        Range: `${offset}-${offset + 499}`
      }
    });
    if (!response.ok) {
      throw new Error(`Approved community quizzes could not be loaded (${response.status}): ${await response.text()}`);
    }

    page = await response.json();
    if (!Array.isArray(page)) {
      throw new Error('The community quiz service returned an unexpected response.');
    }
    quizzes.push(...page.map((submission) => ({
      id: submission.id,
      title: submission.title,
      grade: submission.grade_level || submission.course,
      educationLevel: submission.education_level,
      course: submission.course,
      subject: submission.subject,
      type: submission.question_type,
      difficulty: submission.difficulty,
      createdBy: submission.submitted_by,
      questions: submission.questions.map((question) => ({
        ...question,
        type: submission.question_type
      }))
    })));
    offset += page.length;
  } while (page.length === 500);

  return quizzes;
}

async function displayAvailableQuizzes() {
  const username = getCurrentUsername();
  const localQuizzes = JSON.parse(localStorage.getItem('quizzes') || '[]')
    .filter((quiz) => quiz.createdBy !== username);

  try {
    const sharedQuizzes = await loadApprovedCommunityQuizzes();
    const quizzesById = new Map([...localQuizzes, ...sharedQuizzes]
      .filter((quiz) => quiz.createdBy !== username)
      .map((quiz) => [quiz.id, quiz]));
    renderQuizCollection(
      availableQuizContainer,
      [...quizzesById.values()].map((quiz) => ({ quiz, pending: false })),
      'No quizzes are available yet.'
    );
  } catch (error) {
    renderQuizCollection(
      availableQuizContainer,
      localQuizzes.map((quiz) => ({ quiz, pending: false })),
      'No quizzes are available yet.'
    );
    const message = document.createElement('p');
    message.className = 'quiz-status is-error';
    message.textContent = error.message;
    availableQuizContainer.appendChild(message);
  }
}

async function displayMyQuizzes() {
  const username = getCurrentUsername();
  const localPublished = JSON.parse(localStorage.getItem('quizzes') || '[]')
    .filter((quiz) => quiz.createdBy === username);
  let publishedQuizzes = localPublished;
  let communityLoadError = null;
  try {
    const sharedQuizzes = await loadApprovedCommunityQuizzes();
    publishedQuizzes = [
      ...localPublished,
      ...sharedQuizzes.filter((quiz) => quiz.createdBy === username)
    ];
  } catch (error) {
    communityLoadError = error;
  }
  const publishedIds = new Set(publishedQuizzes.map((quiz) => quiz.id));
  const pendingQuizzes = [
    ...JSON.parse(localStorage.getItem('pendingQuizzes') || '[]'),
    ...JSON.parse(localStorage.getItem('pendingSharedQuizzes') || '[]')
  ]
    .filter((quiz) => quiz.createdBy === username && !publishedIds.has(quiz.id))
    .map((quiz) => ({ quiz, pending: true }));

  renderQuizCollection(
    myQuizContainer,
    [
      ...publishedQuizzes.map((quiz) => ({ quiz, pending: false })),
      ...pendingQuizzes
    ],
    'You have not created any quizzes yet.'
  );
  if (communityLoadError) {
    const message = document.createElement('p');
    message.className = 'quiz-status is-error';
    message.textContent = communityLoadError.message;
    myQuizContainer.appendChild(message);
  }
}

function displayMyResults() {
  const username = getCurrentUsername();
  const results = (JSON.parse(localStorage.getItem('quizResults')) || [])
    .filter((result) => result.username === username);
  resultsContainer.replaceChildren();

  if (!results.length) {
    const message = document.createElement('p');
    message.textContent = 'No quiz results yet.';
    resultsContainer.appendChild(message);
    return;
  }

  results.forEach((result) => {
    const card = document.createElement('article');
    card.className = 'result-card';
    const title = document.createElement('h4');
    title.textContent = result.title;
    const metadata = document.createElement('p');
    const difficulty = result.difficulty
      ? ` | Difficulty: ${result.difficulty.charAt(0).toUpperCase()}${result.difficulty.slice(1)}`
      : '';
    metadata.textContent = `Subject: ${result.subject} | Grade: ${result.grade}${difficulty}`;
    const score = document.createElement('p');
    score.textContent = `Score: ${result.score} / ${result.total}`;
    const date = document.createElement('p');
    date.textContent = `Date: ${new Date(result.date).toLocaleString()}`;
    card.append(title, metadata, score, date);
    resultsContainer.appendChild(card);
  });
}

if (usernameDisplay) {
  const username = localStorage.getItem('username');
  if (username) usernameDisplay.textContent = `Hello, ${username}`;
}

if (logoutBtn) {
  logoutBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to logout?')) {
      localStorage.removeItem('username');
      window.location.href = 'index.html';
    }
  });
}

if (availableQuizContainer) displayAvailableQuizzes();
if (myQuizContainer) displayMyQuizzes();
if (resultsContainer) displayMyResults();
