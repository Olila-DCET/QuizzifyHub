const studentCreateQuizBtn = document.getElementById('student-create-quiz-btn');
const studentQuizModal = document.getElementById('student-quiz-modal');
const closeStudentQuizModal = document.getElementById('close-student-quiz-modal');
const studentQuizForm = document.getElementById('student-quiz-form');
const studentQuizQuestionsDiv = document.getElementById('student-quiz-questions');
const cancelStudentQuizBtn = document.getElementById('cancel-student-quiz-btn');
const studentQuizEducationLevel = document.getElementById('student-quiz-education-level');
const studentQuizGrade = document.getElementById('student-quiz-grade');
const studentQuizGradeLabel = document.getElementById('student-quiz-grade-label');
const studentQuizCourse = document.getElementById('student-quiz-course');
const studentQuizCourseLabel = document.getElementById('student-quiz-course-label');

let studentQuizData = null;
let studentQuestions = [];
let studentQuizSubmitting = false;

function resetStudentQuizModal() {
  if (studentQuizSubmitting) return;
  studentQuizModal.style.display = 'none';
  studentQuizForm.style.display = '';
  studentQuizQuestionsDiv.innerHTML = '';
  studentQuizForm.reset();
  studentQuizData = null;
  studentQuestions = [];
  studentQuizSubmitting = false;
}

studentQuizEducationLevel.addEventListener('change', syncStudentQuizEducationFields);

function syncStudentQuizEducationFields() {
  const isCollege = studentQuizEducationLevel.value === 'college';
  studentQuizGrade.hidden = isCollege;
  studentQuizGrade.disabled = isCollege;
  studentQuizGrade.required = !isCollege;
  studentQuizGradeLabel.hidden = isCollege;
  studentQuizCourse.hidden = !isCollege;
  studentQuizCourse.disabled = !isCollege;
  studentQuizCourse.required = isCollege;
  studentQuizCourseLabel.hidden = !isCollege;
}

syncStudentQuizEducationFields();

[closeStudentQuizModal, cancelStudentQuizBtn].forEach(btn => {
  if (btn) btn.addEventListener('click', resetStudentQuizModal);
});

if (studentCreateQuizBtn) {
  studentCreateQuizBtn.addEventListener('click', () => {
    studentQuizModal.style.display = 'flex';
    studentQuizForm.style.display = '';
    studentQuizQuestionsDiv.innerHTML = '';
    studentQuizForm.reset();
    syncStudentQuizEducationFields();
    studentQuizData = null;
    studentQuestions = [];
  });
}

const username = localStorage.getItem('username');

if (studentQuizForm) {
  studentQuizForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const title = document.getElementById('student-quiz-title').value.trim();
    const educationLevel = studentQuizEducationLevel.value;
    const grade = studentQuizGrade.value.trim();
    const course = studentQuizCourse.value.trim();
    const subject = document.getElementById('student-quiz-subject').value.trim();
    const difficulty = document.getElementById('student-quiz-difficulty').value;
    const type = studentQuizForm.querySelector('input[name="student-answer-type"]:checked')?.value;
    const licenseAgreed = document.getElementById('student-quiz-license-agreement').checked;

    if (!title || !(educationLevel === 'college' ? course : grade) || !subject || !type || !licenseAgreed) {
      alert('Please complete every field and confirm you may share the questions.');
      return;
    }

    if (!window.crypto || typeof window.crypto.randomUUID !== 'function') {
      alert('Secure quiz submission is not supported by this browser. Please use an updated browser over HTTPS.');
      return;
    }

    studentQuizData = {
      id: window.crypto.randomUUID(),
      title,
      educationLevel,
      grade: educationLevel === 'k12' ? grade : course,
      gradeLevel: educationLevel === 'k12' ? grade : null,
      course: educationLevel === 'college' ? course : null,
      subject,
      type,
      difficulty,
      questions: [],
      createdBy: username || 'guest',
      licenseAgreed
    };
    studentQuestions = [];
    studentQuizForm.style.display = 'none';
    renderStudentQuestionForm();
  });
}

function renderStudentQuestionForm() {
  if (studentQuestions.length >= 10) {
    void saveStudentQuiz();
    return;
  }

  studentQuizQuestionsDiv.innerHTML = `
    <form id="student-question-form">
      <input type="text" id="student-question-text" placeholder="Enter question" maxlength="1000" required />
      ${studentQuizData.type === 'multiple' ? `
        <input type="text" id="student-option1" placeholder="Option A" maxlength="500" required />
        <input type="text" id="student-option2" placeholder="Option B" maxlength="500" required />
        <input type="text" id="student-option3" placeholder="Option C" maxlength="500" required />
        <input type="text" id="student-option4" placeholder="Option D" maxlength="500" required />
        <input type="text" id="student-answer" placeholder="Correct Option (A, B, C, or D)" maxlength="500" required />
      ` : `
        <input type="text" id="student-answer" placeholder="Correct Answer" maxlength="500" required />
      `}
      <button type="submit" class="btn btn-primary">Add Question</button>
      <button type="button" id="finish-student-quiz-btn" class="btn btn-secondary" ${studentQuestions.length < 5 ? 'disabled' : ''}>Finish Quiz</button>
      <button type="button" id="cancel-question-btn" class="btn btn-secondary">Cancel</button>
    </form>
    <p>${studentQuestions.length}/10 questions added. Add at least 5 before submitting.</p>
  `;

  document.getElementById('cancel-question-btn').addEventListener('click', resetStudentQuizModal);
  document.getElementById('finish-student-quiz-btn').addEventListener('click', () => {
    if (studentQuestions.length >= 5) void saveStudentQuiz();
  });

  document.getElementById('student-question-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const questionText = document.getElementById('student-question-text').value.trim();
    const answer = document.getElementById('student-answer').value.trim();

    if (!questionText || questionText.length > 1000 || !answer || answer.length > 500) {
      alert('Please fill in all required fields.');
      return;
    }

    let question = { questionText, answer };

    if (studentQuizData.type === 'multiple') {
      const options = [
        document.getElementById('student-option1').value.trim(),
        document.getElementById('student-option2').value.trim(),
        document.getElementById('student-option3').value.trim(),
        document.getElementById('student-option4').value.trim()
      ];
      if (options.some(opt => !opt || opt.length > 500) || new Set(options.map((option) => option.toLowerCase())).size !== 4) {
        alert('Enter four non-empty, unique answer options.');
        return;
      }
      if (!['A', 'B', 'C', 'D'].includes(answer.toUpperCase())) {
        alert('Correct option must be A, B, C, or D.');
        return;
      }
      question.options = options;
      question.answer = answer.toUpperCase();
    }

    studentQuestions.push(question);

    if (studentQuestions.length === 10) {
      void saveStudentQuiz();
    } else {
      renderStudentQuestionForm();
    }
  });
}

async function saveStudentQuiz() {
  if (!studentQuizData || studentQuizSubmitting || studentQuestions.length < 5 || studentQuestions.length > 10) {
    return;
  }

  studentQuizSubmitting = true;
  studentQuizData.questions = studentQuestions;
  const finishButton = document.getElementById('finish-student-quiz-btn');
  if (finishButton) finishButton.disabled = true;
  const addQuestionButton = document.querySelector('#student-question-form button[type="submit"]');
  if (addQuestionButton) addQuestionButton.disabled = true;
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  studentQuizQuestionsDiv.appendChild(message);

  try {
    const config = window.QUIZZIFY_SUPABASE_CONFIG;
    if (!config || !config.url || !config.publishableKey) {
      throw new Error('The shared quiz submission service is not configured.');
    }

    const projectUrl = new URL(config.url);
    if (projectUrl.protocol !== 'https:') {
      throw new Error('The Supabase project URL must use HTTPS.');
    }

    const pending = JSON.parse(localStorage.getItem('pendingSharedQuizzes') || '[]');
    if (!Array.isArray(pending)) {
      throw new Error('Saved shared quiz submission data is not a valid list. Clear the corrupted pendingSharedQuizzes entry before continuing.');
    }

    const response = await fetch(`${projectUrl.origin}/rest/v1/quiz_submissions?on_conflict=id`, {
      method: 'POST',
      headers: {
        apikey: config.publishableKey,
        'Content-Type': 'application/json',
        Prefer: 'resolution=ignore-duplicates,return=minimal'
      },
      body: JSON.stringify({
        id: studentQuizData.id,
        title: studentQuizData.title,
        education_level: studentQuizData.educationLevel,
        grade_level: studentQuizData.gradeLevel,
        course: studentQuizData.course,
        subject: studentQuizData.subject,
        difficulty: studentQuizData.difficulty,
        question_type: studentQuizData.type,
        questions: studentQuizData.questions,
        submitted_by: studentQuizData.createdBy,
        license_agreed: studentQuizData.licenseAgreed
      })
    });

    if (!response.ok) {
      throw new Error(`Quiz submission failed (${response.status}): ${await response.text()}`);
    }

    pending.push(studentQuizData);
    try {
      localStorage.setItem('pendingSharedQuizzes', JSON.stringify(pending));
      message.textContent = 'Submitted to the shared quiz bank. It will appear for everyone after admin approval.';
    } catch (error) {
      message.textContent = `Submitted for admin review, but this browser could not save its local pending status: ${error.message}`;
      message.classList.add('is-error');
    }
    studentQuizSubmitting = false;
    setTimeout(resetStudentQuizModal, 2200);
  } catch (error) {
    studentQuizSubmitting = false;
    if (finishButton) finishButton.disabled = false;
    if (addQuestionButton) addQuestionButton.disabled = studentQuestions.length >= 10;
    message.textContent = error.message;
    message.classList.add('is-error');
  }
}

// Modal close on outside click
window.addEventListener('click', (e) => {
  if (studentQuizModal.style.display === 'flex' && e.target === studentQuizModal) {
    resetStudentQuizModal();
  }
});