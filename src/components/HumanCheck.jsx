import React, { useState, useEffect } from 'react';
import { ShieldCheck } from 'lucide-react';

export default function HumanCheck({ lang = 'ar', onVerifyChange }) {
  const [nums, setNums] = useState(() => ({
    a: Math.floor(Math.random() * 8) + 2,
    b: Math.floor(Math.random() * 8) + 1
  }));
  const [answer, setAnswer] = useState('');

  useEffect(() => {
    const parsed = parseInt(answer.trim(), 10);
    onVerifyChange(parsed === nums.a + nums.b);
  }, [answer, nums, onVerifyChange]);

  const regenerate = () => {
    setNums({
      a: Math.floor(Math.random() * 8) + 2,
      b: Math.floor(Math.random() * 8) + 1
    });
    setAnswer('');
  };

  return (
    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
        <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
        <span>
          {lang === 'ar'
            ? `تحقق بشري: ما ناتج`
            : `Human check: What is`}
          {' '}
          <span dir="ltr" className="font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400">
            {nums.a} + {nums.b}
          </span>
          {' ?'}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="number"
          inputMode="numeric"
          required
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          aria-label={lang === 'ar' ? 'نتيجة التحقق البشري' : 'Human verification answer'}
          placeholder="?"
          className="w-16 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-center font-mono font-bold text-slate-900 dark:text-white"
        />
        <button
          type="button"
          onClick={regenerate}
          className="text-[11px] font-bold text-slate-400 hover:text-amber-500"
          title={lang === 'ar' ? 'تغيير السؤال' : 'New question'}
        >
          ↻
        </button>
      </div>
    </div>
  );
}
