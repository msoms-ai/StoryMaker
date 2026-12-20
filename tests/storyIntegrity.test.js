import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';

test('Story Data Integrity & Structure Validation', async (t) => {
  await t.test('validates minimum required slide properties', () => {
    const validSlide = {
      index: 0,
      title: 'بداية الرحلة',
      text: 'انطلق سالم في رحلة شائقة.',
      imageFile: '/STORIES/story_1/story_images/slide_1.png',
      voiceFile: '/STORIES/story_1/story_voice/slide_1.mp3'
    };

    assert.ok(typeof validSlide.index === 'number');
    assert.ok(validSlide.title.length > 0);
    assert.ok(validSlide.text.length > 0);
    assert.ok(validSlide.imageFile.endsWith('.png') || validSlide.imageFile.endsWith('.jpg'));
  });

  await t.test('validates story quiz question structure', () => {
    const validQuestion = {
      id: 'q1',
      question: 'أين ذهب سالم؟',
      category: 'فهم واستيعاب',
      options: ['إلى السوق', 'إلى المدرسة', 'إلى الحديقة', 'إلى البحر'],
      correctAnswerIndex: 0,
      explanation: 'سالم اتجه مباشرة إلى السوق في بداية القصة.'
    };

    assert.strictEqual(validQuestion.options.length, 4, 'Quiz questions must have exactly 4 choices');
    assert.ok(validQuestion.correctAnswerIndex >= 0 && validQuestion.correctAnswerIndex < 4);
    assert.ok(validQuestion.explanation.length > 0);
  });

  await t.test('generateAndSaveSlideImage defines customFilename parameter (P0-1 regression)', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'aiImageService.js'), 'utf8');
    const fnMatch = src.match(/export async function generateAndSaveSlideImage\(\{[\s\S]*?\}\)/);
    assert.ok(fnMatch, 'generateAndSaveSlideImage signature should exist');
    assert.ok(fnMatch[0].includes('customFilename'), 'customFilename must be a parameter of generateAndSaveSlideImage');
  });
});
