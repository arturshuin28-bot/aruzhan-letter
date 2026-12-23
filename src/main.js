import './style.css';
import { supabase } from './supabaseClient.js';

const TOTAL_STEPS = 5;

const stepIndicator = document.getElementById('step-indicator');
const screens = Array.from(document.querySelectorAll('[data-screen]'));
const ambientLayer = document.getElementById('ambient-layer');
const floatingNoLayer = document.getElementById('floating-no-layer');
const choiceArena = document.getElementById('choice-arena');
const btnYes = document.getElementById('btn-yes');
const btnNo = document.getElementById('btn-no');

const dateForm = document.getElementById('date-form');
const formError = document.getElementById('form-error');
const submitBtn = document.getElementById('submit-btn');
const submitSpinner = document.getElementById('submit-spinner');
const submitLabel = document.getElementById('submit-label');

const summaryDate = document.getElementById('summary-date');
const summaryTime = document.getElementById('summary-time');
const summaryPlace = document.getElementById('summary-place');
const summaryNoteRow = document.getElementById('summary-note-row');
const summaryNote = document.getElementById('summary-note');

let currentScreen = 1;
let isTransitioning = false;
let noAttempts = 0;
let isNoFloating = false;
let lastDodgeTime = 0;

// Живые полупрозрачные красные лепестки роз по левому и правому краям экрана
function createAmbientPetals() {
  if (!ambientLayer) return;

  const createRosePetalSvg = (idx) => {
    const gradId = `petalGrad-${idx}`;
    return `
      <svg viewBox="0 0 40 48" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="${gradId}" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#E56B7A" />
            <stop offset="55%" stop-color="#C62B3D" />
            <stop offset="100%" stop-color="#8C1623" />
          </radialGradient>
        </defs>
        <path
          d="M21 3 C31 7, 37 18, 35 30 C33 39, 25 45, 17 44 C9 43, 4 34, 6 23 C8 12, 13 6, 21 3 Z"
          fill="url(#${gradId})"
        />
      </svg>
    `;
  };

  // Лепестки расположены только по боковым полям, чтобы не перекрывать карточку с текстом
  const petals = [
    { side: 'left', offset: '2%', size: 28, duration: 22, delay: -3, sway: '22px', rotStart: '-15deg', rotEnd: '110deg', opacity: 0.55, hideOnMobile: false },
    { side: 'left', offset: '7%', size: 18, duration: 26, delay: -14, sway: '-18px', rotStart: '25deg', rotEnd: '-95deg', opacity: 0.42, hideOnMobile: true },
    { side: 'left', offset: '13%', size: 22, duration: 24, delay: -8, sway: '16px', rotStart: '10deg', rotEnd: '130deg', opacity: 0.35, hideOnMobile: true },
    { side: 'left', offset: '4%', size: 15, duration: 29, delay: -20, sway: '14px', rotStart: '-30deg', rotEnd: '85deg', opacity: 0.32, hideOnMobile: false },
    { side: 'right', offset: '3%', size: 30, duration: 23, delay: -6, sway: '-24px', rotStart: '20deg', rotEnd: '-115deg', opacity: 0.58, hideOnMobile: false },
    { side: 'right', offset: '9%', size: 20, duration: 27, delay: -16, sway: '20px', rotStart: '-20deg', rotEnd: '105deg', opacity: 0.45, hideOnMobile: true },
    { side: 'right', offset: '14%', size: 16, duration: 25, delay: -11, sway: '-15px', rotStart: '35deg', rotEnd: '-90deg', opacity: 0.32, hideOnMobile: true },
    { side: 'right', offset: '5%', size: 24, duration: 21, delay: -2, sway: '-18px', rotStart: '-12deg', rotEnd: '125deg', opacity: 0.48, hideOnMobile: false },
  ];

  petals.forEach((p, idx) => {
    const el = document.createElement('span');
    el.className = p.hideOnMobile ? 'ambient-petal hidden sm:block' : 'ambient-petal';
    if (p.side === 'left') {
      el.style.left = p.offset;
    } else {
      el.style.right = p.offset;
    }
    el.style.width = `${p.size}px`;
    el.style.height = `${Math.round(p.size * 1.2)}px`;
    el.style.animationDuration = `${p.duration}s`;
    el.style.animationDelay = `${p.delay}s`;
    el.style.setProperty('--sway', p.sway);
    el.style.setProperty('--rot-start', p.rotStart);
    el.style.setProperty('--rot-end', p.rotEnd);
    el.style.setProperty('--p-opacity', String(p.opacity));
    el.innerHTML = createRosePetalSvg(idx);
    ambientLayer.appendChild(el);
  });
}

createAmbientPetals();

// Загрузка фото с проверкой запасных имён файлов в public/
document.querySelectorAll('.memory-photo').forEach((img) => {
  const fallback = img.parentElement?.querySelector('.photo-fallback');
  const candidates = (img.dataset.fallbacks || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let candidateIndex = 0;

  const handleImageError = () => {
    if (candidateIndex < candidates.length) {
      img.src = candidates[candidateIndex];
      candidateIndex += 1;
      return;
    }
    img.classList.add('hidden');
    fallback?.classList.remove('hidden');
  };

  img.addEventListener('error', handleImageError);
  if (img.complete && img.naturalWidth === 0) {
    handleImageError();
  }
});

function updateStepHeader(screenNum) {
  if (screenNum <= TOTAL_STEPS) {
    stepIndicator.textContent = `0${screenNum} / 0${TOTAL_STEPS}`;
  } else {
    stepIndicator.textContent = '';
  }
}

// Полная очистка и скрытие кнопки «Нет» вне 4-го экрана
function teardownNoButton(keepVisibleOnScreen4 = false) {
  if (isNoFloating || btnNo.parentElement === floatingNoLayer) {
    btnNo.classList.remove('btn-no-floating');
    btnNo.style.left = '';
    btnNo.style.top = '';
    choiceArena.appendChild(btnNo);
    isNoFloating = false;
  }

  noAttempts = 0;
  btnYes.style.transform = '';
  choiceArena.style.paddingTop = '';
  choiceArena.style.paddingBottom = '';

  if (keepVisibleOnScreen4) {
    floatingNoLayer.classList.remove('hidden');
    btnNo.classList.remove('hidden');
  } else {
    floatingNoLayer.classList.add('hidden');
    btnNo.classList.add('hidden');
  }
}

function goToScreen(targetNum) {
  if (isTransitioning || targetNum === currentScreen) return;
  const currentEl = screens.find((el) => Number(el.dataset.screen) === currentScreen);
  const nextEl = screens.find((el) => Number(el.dataset.screen) === targetNum);
  if (!currentEl || !nextEl) return;

  isTransitioning = true;

  // Сразу скрываем убегающую кнопку «Нет» при уходе с 4-го экрана
  if (targetNum !== 4) {
    teardownNoButton(false);
  }

  currentEl.classList.remove('is-active');
  currentEl.classList.add('is-leaving');

  window.setTimeout(() => {
    currentEl.classList.add('hidden');
    currentEl.classList.remove('is-leaving');

    if (targetNum === 4) {
      teardownNoButton(true);
    }

    nextEl.classList.remove('hidden');
    nextEl.classList.add('is-entering');

    // Принудительный reflow для плавного fade/slide входа
    void nextEl.offsetWidth;

    nextEl.classList.remove('is-entering');
    nextEl.classList.add('is-active');

    currentScreen = targetNum;
    updateStepHeader(targetNum);

    window.setTimeout(() => {
      isTransitioning = false;
    }, 340);
  }, 220);
}

// Инициализируем скрытое состояние слоя кнопки «Нет» до попадания на 4-й экран
teardownNoButton(false);

// Навигация «Дальше» и «Назад»
document.querySelectorAll('[data-next]').forEach((btn) => {
  btn.addEventListener('click', () => {
    goToScreen(currentScreen + 1);
  });
});

document.querySelectorAll('[data-prev]').forEach((btn) => {
  btn.addEventListener('click', () => {
    goToScreen(currentScreen - 1);
  });
});

// Логика убегающей кнопки «Нет» и растущей кнопки «Да»
function growYesButton() {
  const baseWidth = btnYes.offsetWidth || 100;
  const maxSafeScale = Math.min(2.05, (window.innerWidth - 48) / baseWidth);
  const targetScale = Math.min(1 + noAttempts * 0.14, maxSafeScale);

  btnYes.style.transform = `scale(${targetScale.toFixed(3)})`;

  // Добавляем вертикальный воздух вокруг кнопки, чтобы не наезжать на текст при росте
  const extraPadding = Math.max(0, (targetScale - 1) * 24);
  choiceArena.style.paddingTop = `${extraPadding.toFixed(0)}px`;
  choiceArena.style.paddingBottom = `${extraPadding.toFixed(0)}px`;
}

function rectsOverlap(a, b, buffer = 16) {
  return !(
    a.right + buffer < b.left ||
    a.left - buffer > b.right ||
    a.bottom + buffer < b.top ||
    a.top - buffer > b.bottom
  );
}

function pickRandomPosition(btnRect, pointerX, pointerY) {
  const edgePad = 16;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const maxLeft = Math.max(edgePad, vw - btnRect.width - edgePad);
  const maxTop = Math.max(edgePad, vh - btnRect.height - edgePad);
  const yesRect = btnYes.getBoundingClientRect();

  let bestCandidate = { left: edgePad, top: edgePad, score: -Infinity };

  for (let i = 0; i < 30; i += 1) {
    const left = edgePad + Math.random() * Math.max(0, maxLeft - edgePad);
    const top = edgePad + Math.random() * Math.max(0, maxTop - edgePad);
    const candidateRect = {
      left,
      top,
      right: left + btnRect.width,
      bottom: top + btnRect.height,
    };

    if (rectsOverlap(candidateRect, yesRect, 20)) {
      continue;
    }

    const centerX = left + btnRect.width / 2;
    const centerY = top + btnRect.height / 2;
    const distFromPointer =
      pointerX != null && pointerY != null
        ? Math.hypot(centerX - pointerX, centerY - pointerY)
        : 200;
    const distFromCurrent = Math.hypot(left - btnRect.left, top - btnRect.top);

    if (distFromPointer > 90 && distFromCurrent > 70) {
      return { left, top };
    }

    const score = distFromPointer + distFromCurrent;
    if (score > bestCandidate.score) {
      bestCandidate = { left, top, score };
    }
  }

  return { left: bestCandidate.left, top: bestCandidate.top };
}

function dodgeNoButton(event) {
  if (currentScreen !== 4 || isTransitioning) return;
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }

  // Защита от двойного срабатывания touchstart + pointerenter/click за один жест
  const now = Date.now();
  if (now - lastDodgeTime < 120) return;
  lastDodgeTime = now;

  noAttempts += 1;
  growYesButton();

  const currentRect = btnNo.getBoundingClientRect();
  const pointerX =
    event?.touches?.[0]?.clientX ?? event?.clientX ?? null;
  const pointerY =
    event?.touches?.[0]?.clientY ?? event?.clientY ?? null;

  if (!isNoFloating) {
    floatingNoLayer.classList.remove('hidden');
    btnNo.style.left = `${currentRect.left}px`;
    btnNo.style.top = `${currentRect.top}px`;
    btnNo.classList.add('btn-no-floating');
    floatingNoLayer.appendChild(btnNo);
    isNoFloating = true;

    // Даём браузеру зафиксировать стартовые координаты перед переходом
    void btnNo.offsetWidth;
  }

  const nextPos = pickRandomPosition(currentRect, pointerX, pointerY);
  btnNo.style.left = `${Math.round(nextPos.left)}px`;
  btnNo.style.top = `${Math.round(nextPos.top)}px`;
}

// Наведение мышью (только mouse, чтобы на мобильных не срабатывало дважды до touch)
btnNo.addEventListener('pointerenter', (e) => {
  if (e.pointerType === 'mouse') {
    dodgeNoButton(e);
  }
});

// Тап на мобильных устройствах и клик / фокус с клавиатуры
btnNo.addEventListener('touchstart', dodgeNoButton, { passive: false });
btnNo.addEventListener('click', dodgeNoButton);

window.addEventListener('resize', () => {
  if (currentScreen !== 4) return;
  if (noAttempts > 0) {
    growYesButton();
  }
  if (isNoFloating) {
    const rect = btnNo.getBoundingClientRect();
    const edgePad = 16;
    const clampedLeft = Math.min(
      Math.max(edgePad, rect.left),
      Math.max(edgePad, window.innerWidth - rect.width - edgePad)
    );
    const clampedTop = Math.min(
      Math.max(edgePad, rect.top),
      Math.max(edgePad, window.innerHeight - rect.height - edgePad)
    );
    btnNo.style.left = `${Math.round(clampedLeft)}px`;
    btnNo.style.top = `${Math.round(clampedTop)}px`;
  }
});

btnYes.addEventListener('click', () => {
  goToScreen(5);
});

// Отправка формы в Supabase
function setFormLoading(loading) {
  submitBtn.disabled = loading;
  submitSpinner.classList.toggle('hidden', !loading);
  submitLabel.textContent = loading ? 'Отправляю...' : 'Я согласна!';
}

function showFormError(message) {
  formError.textContent = message;
  formError.classList.remove('hidden');
}

function hideFormError() {
  formError.textContent = '';
  formError.classList.add('hidden');
}

function formatRussianDate(isoDate) {
  if (!isoDate) return '';
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const dateObj = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dateObj);
}

dateForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  hideFormError();

  const formData = new FormData(dateForm);
  const selected_date = String(formData.get('selected_date') || '').trim();
  const selected_time = String(formData.get('selected_time') || '').trim();
  const place = String(formData.get('place') || '').trim();
  const note = String(formData.get('note') || '').trim();

  if (!selected_date || !selected_time || !place) {
    showFormError('Пожалуйста, заполни дату, время и место нашей прогулки.');
    return;
  }

  if (!supabase) {
    showFormError(
      'Не удалось подключиться к серверу: проверь настройки VITE_SUPABASE_URL и VITE_SUPABASE_ANON_KEY в файле .env.'
    );
    return;
  }

  setFormLoading(true);

  try {
    const { error } = await supabase.from('date_responses').insert([
      {
        responder_name: 'Аружан',
        answer: 'Да',
        selected_date,
        selected_time,
        place,
        note: note || null,
      },
    ]);

    if (error) {
      throw error;
    }

    summaryDate.textContent = formatRussianDate(selected_date);
    summaryTime.textContent = selected_time;
    summaryPlace.textContent = place;

    if (note) {
      summaryNote.textContent = note;
      summaryNoteRow.classList.remove('hidden');
    } else {
      summaryNoteRow.classList.add('hidden');
    }

    goToScreen(6);
  } catch (err) {
    console.error('Supabase insert error:', err);
    showFormError(
      'Не получилось отправить приглашение. Проверь интернет-соединение и попробуй ещё раз.'
    );
  } finally {
    setFormLoading(false);
  }
});
