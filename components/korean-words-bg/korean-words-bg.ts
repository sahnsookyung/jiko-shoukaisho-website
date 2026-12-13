import { loadDisplayFont } from '../../utils/display-font';

const koreanWords: string[] = [
    "하늘", "땅", "바람", "구름", "별", "달", "해",
    "왕국", "전설", "역사", "기억", "영원", "시간",
    "사랑", "운명", "약속", "평화", "희망", "꿈",
    "검", "방패", "전사", "영웅", "용기",
    "눈물", "미소", "아침", "노을", "바다", "강",
    "달빛", "불꽃", "그림자", "메아리", "천하", "만세"
];

const fontSize = 26;
const lineHeight = 1.2 * fontSize;

export function initWatermark() {
    const background = document.getElementById('ancient-bg')!;
    let timer: number;
    let resizeTimer: number;

    function createColumn() {
        const column = document.createElement('div');
        column.className = 'bg-column';
        background.append(column);

        let stream = '';
        while (stream.length * lineHeight < innerHeight + 100) {
            stream += koreanWords[Math.floor(Math.random() * koreanWords.length)] + ' ';
        }

        // Recycle the lit character and its short fading trail, instead of
        // keeping hundreds of transparent glyphs in the page.
        const glyphs = Array.from({ length: 5 }, () => {
            const glyph = document.createElement('span');
            glyph.className = 'bg-char';
            column.append(glyph);
            return glyph;
        });
        const interval = 120 * (.8 + Math.random() * .7);
        let index = Math.floor(Math.random() * stream.length);
        let head = 0;
        let nextStep = 0;

        return (now: number) => {
            if (now < nextStep) return;
            const active = glyphs[head];
            active.textContent = stream[index] ?? '';
            active.style.transform = `translateY(${index * lineHeight}px)`;
            active.style.opacity = '1';
            glyphs[(head + 4) % 5].style.opacity = '.6';
            glyphs[(head + 3) % 5].style.opacity = '0';
            nextStep = now + interval;
            head = (head + 1) % glyphs.length;
            index = (index + 1) % (stream.length + 5);
        };
    }

    function reset() {
        window.clearInterval(timer);
        background.replaceChildren();
        background.style.fontSize = `${fontSize}px`;
        const columns = Array.from({ length: Math.floor(innerWidth / (2 * fontSize)) }, createColumn);
        timer = window.setInterval(() => {
            const now = performance.now();
            columns.forEach(update => update(now));
        }, 50);
    }

    function resize() {
        clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(reset, 100);
    }

    return {
        start() {
            loadDisplayFont('Yeon Sung', koreanWords.join(''));
            reset();
            window.addEventListener('resize', resize);
        },
        stop() {
            window.removeEventListener('resize', resize);
            clearTimeout(resizeTimer);
            clearInterval(timer);
            background.replaceChildren();
        },
    };
}
