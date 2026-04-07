export type PetGreetingReason = 'welcome' | 'idle' | 'task-complete';

export interface PetGreetingContext {
  shouldWelcome: boolean;
  isFirstLogin: boolean;
  isConsecutiveLogin: boolean;
  streak: number;
  completedTasks: number;
  timeSegment: 'morning' | 'noon' | 'afternoon' | 'evening' | 'late-night';
  festival: string | null;
}

interface PetGreetingProfile {
  firstSeenDate: string;
  lastSeenDate: string;
  streak: number;
  completedTasks: number;
  welcomeShownOn: string | null;
}

const STORAGE_KEY = 'clawx.desktop-pet.greeting-profile';

function getTodayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function getFestival(date = new Date()): string | null {
  const monthDay = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const festivals: Record<string, string> = {
    '01-01': '元旦',
    '02-14': '情人节',
    '03-08': '女神节',
    '05-01': '劳动节',
    '06-01': '儿童节',
    '09-10': '教师节',
    '10-01': '国庆节',
    '12-24': '平安夜',
    '12-25': '圣诞节',
  };

  return festivals[monthDay] || null;
}

function getTimeSegment(date = new Date()): PetGreetingContext['timeSegment'] {
  const hour = date.getHours();
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 14) return 'noon';
  if (hour >= 14 && hour < 18) return 'afternoon';
  if (hour >= 18 && hour < 23) return 'evening';
  return 'late-night';
}

function safeParseProfile(raw: string | null): PetGreetingProfile | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PetGreetingProfile;
  } catch {
    return null;
  }
}

function readProfile(): PetGreetingProfile | null {
  try {
    return safeParseProfile(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function writeProfile(profile: PetGreetingProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
  }
}

function pickOne<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function composeGreeting(parts: string[]): string {
  return parts.filter(Boolean).join(' ');
}

export function preparePetGreetingContext(now = new Date()): PetGreetingContext {
  const today = getTodayKey(now);
  const previous = readProfile();
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getTodayKey(yesterday);

  const isFirstLogin = !previous;
  const isConsecutiveLogin = Boolean(previous && previous.lastSeenDate === yesterdayKey);
  const streak = isFirstLogin
    ? 1
    : previous?.lastSeenDate === today
      ? previous.streak
      : previous?.lastSeenDate === yesterdayKey
        ? previous.streak + 1
        : 1;

  const profile: PetGreetingProfile = {
    firstSeenDate: previous?.firstSeenDate || today,
    lastSeenDate: today,
    streak,
    completedTasks: previous?.completedTasks || 0,
    welcomeShownOn: previous?.welcomeShownOn === today ? today : null,
  };

  writeProfile(profile);

  return {
    shouldWelcome: profile.welcomeShownOn !== today,
    isFirstLogin,
    isConsecutiveLogin,
    streak,
    completedTasks: profile.completedTasks,
    timeSegment: getTimeSegment(now),
    festival: getFestival(now),
  };
}

export function markPetWelcomeShown(): void {
  const profile = readProfile();
  if (!profile) return;
  const today = getTodayKey();
  writeProfile({
    ...profile,
    welcomeShownOn: today,
  });
}

export function recordPetTaskCompletion(now = new Date()): PetGreetingContext {
  const context = preparePetGreetingContext(now);
  const profile = readProfile();
  const updatedProfile: PetGreetingProfile = {
    firstSeenDate: profile?.firstSeenDate || getTodayKey(now),
    lastSeenDate: getTodayKey(now),
    streak: profile?.streak || context.streak,
    completedTasks: (profile?.completedTasks || 0) + 1,
    welcomeShownOn: profile?.welcomeShownOn || null,
  };

  writeProfile(updatedProfile);

  return {
    ...context,
    completedTasks: updatedProfile.completedTasks,
  };
}

export function selectPetGreeting(
  reason: PetGreetingReason,
  context: PetGreetingContext,
  options?: { resultText?: string }
): string {
  const timeOpeners: Record<PetGreetingContext['timeSegment'], string[]> = {
    morning: ['早安呀', '早上好呀', '新的一天开始啦'],
    noon: ['中午好', '午安呀', '先伸个懒腰再继续吧'],
    afternoon: ['下午好呀', '下午也要稳稳推进哦', '继续保持今天的节奏吧'],
    evening: ['晚上好呀', '今晚也一起努力吧', '夜色很适合收尾冲刺'],
    'late-night': ['这么晚还在忙呀', '夜深了也要照顾好自己', '我陪你把这段忙完'],
  };

  const endings = ['我就在你身边', '今天也一起加油', '有需要就喊我', '我会继续盯着进度的'];

  if (reason === 'welcome') {
    if (context.festival) {
      return composeGreeting([
        pickOne([`${context.festival}快乐`, `今天是${context.festival}`, `${context.festival}气氛到位啦`]),
        pickOne(['愿你今天灵感满满', '我们来搞点漂亮成果吧', '我已经准备好陪你开工了']),
      ]);
    }

    if (context.isFirstLogin) {
      return composeGreeting([
        pickOne(['初次见面', '欢迎来到这里', '终于等到你啦']),
        pickOne(['以后就让我陪着你办公吧', '今天开始我就是你的桌面搭子了', '我会努力做个有用的小伙伴']),
      ]);
    }

    if (context.isConsecutiveLogin || context.streak >= 2) {
      return composeGreeting([
        pickOne([`第${context.streak}天见面啦`, `连续登录 ${context.streak} 天啦`, '我们已经形成默契了']),
        pickOne(['今天也延续这个节奏吧', '一起把待办清掉', '我继续给你打气']),
      ]);
    }

    return composeGreeting([
      pickOne(timeOpeners[context.timeSegment]),
      pickOne(['欢迎回来', '准备好一起开工了吗', '今天想先搞定哪一件事']),
    ]);
  }

  if (reason === 'task-complete') {
    // 用户建议：直接显示任务输出的结果，而不是固定的提示语
    if (options?.resultText) {
      return options.resultText;
    }

    const taskLead = pickOne([
      '这件事已经处理好啦',
      '收到，任务顺利完成',
      '搞定一项进度啦',
      `今天已经拿下第 ${context.completedTasks} 件任务了`,
    ]);
    const resultTail = pickOne(['要不要继续乘胜追击', '要不要我继续帮你盯下一个', '现在可以稍微放松一下']);

    return composeGreeting([taskLead, resultTail]);
  }

  const scenePool = [
    ...timeOpeners[context.timeSegment],
    ...[
      '记得偶尔活动一下肩膀',
      '慢一点也没关系，稳住就好',
      '如果卡住了，我可以继续陪你想办法',
      '喝口水再回来也来得及',
    ],
  ];

  if (context.festival) {
    scenePool.push(`${context.festival}也要有点仪式感呀`);
  }

  if (context.completedTasks > 0) {
    scenePool.push(`你今天已经完成 ${context.completedTasks} 件事啦`);
  }

  if (context.streak >= 3) {
    scenePool.push(`连续 ${context.streak} 天保持节奏，真的很稳`);
  }

  return composeGreeting([
    pickOne(scenePool),
    pickOne(endings),
  ]);
}
