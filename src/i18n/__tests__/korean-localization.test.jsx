/** @vitest-environment jsdom */

import { useContext } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { campaigns, localizeCampaign } from '../../data/campaigns';
import { missions } from '../../data/missions';
import { loadMissionLocale, localizeMission } from '../../systems/missionLoader';
import { LanguageContext, LanguageProvider } from '../index';
import en from '../locales/en.json';
import ko from '../locales/ko.json';

const HANGUL = /[가-힣]/;
await loadMissionLocale('ko');

function getLeaves(value, path = '') {
  return Object.entries(value).flatMap(([key, child]) => {
    const childPath = path ? `${path}.${key}` : key;
    return typeof child === 'object' ? getLeaves(child, childPath) : [[childPath, child]];
  });
}

describe('ko.json', () => {
  it('has exactly the keys of en.json', () => {
    const keys = (locale) => getLeaves(locale).map(([path]) => path).sort();
    expect(keys(ko)).toEqual(keys(en));
  });

  it('keeps the placeholders of every text', () => {
    const korean = Object.fromEntries(getLeaves(ko));
    const placeholders = (text) => (text.match(/\{\{\w+\}\}/g) || []).sort();
    for (const [path, text] of getLeaves(en)) {
      expect(korean[path].trim(), path).not.toBe('');
      expect(placeholders(korean[path]), path).toEqual(placeholders(text));
    }
  });
});

describe('Korean in the language provider', () => {
  function Languages() {
    const { language, languages, setLanguage, t } = useContext(LanguageContext);
    return (
      <>
        <output>{language}</output>
        <p>{t('navbar.missions')}</p>
        {languages.map(({ code, name }) => (
          <button key={code} type="button" onClick={() => setLanguage(code)}>
            {name}
          </button>
        ))}
      </>
    );
  }
  const open = () => render(<LanguageProvider><Languages /></LanguageProvider>);
  const current = () => screen.getByRole('status').textContent;

  beforeEach(() => localStorage.clear());

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('can be selected and is remembered', () => {
    open();
    expect(current()).toBe('en');
    fireEvent.click(screen.getByRole('button', { name: '한국어' }));
    expect(current()).toBe('ko');
    expect(screen.getByText('미션')).toBeTruthy();
    expect(document.documentElement.lang).toBe('ko');
    expect(localStorage.getItem('soroban_quest_lang')).toBe('ko');

    cleanup();
    open();
    expect(current()).toBe('ko');
  });

  it.each(['ko', 'ko-KR'])('is detected from navigator.language %s', (browserLanguage) => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue([]);
    vi.spyOn(navigator, 'language', 'get').mockReturnValue(browserLanguage);
    open();
    expect(current()).toBe('ko');
  });
});

describe('Korean content', () => {
  it.each(missions.map((mission) => [mission.id, mission]))('translates mission %s', (_id, mission) => {
    const korean = localizeMission(mission, 'ko');
    const english = localizeMission(mission, 'en');
    for (const field of ['title', 'story', 'learningGoal']) expect(korean[field]).toMatch(HANGUL);
    expect(korean.hints).toHaveLength(english.hints.length);

    const codeBlocks = (story) => story.replace(/\r/g, '').match(/```[\s\S]*?```/g);
    expect(codeBlocks(korean.story)).toEqual(codeBlocks(english.story));
  });

  it.each(campaigns.map((campaign) => [campaign.id, campaign]))('translates campaign %s', (_id, campaign) => {
    const korean = localizeCampaign(campaign, 'ko');
    for (const field of ['title', 'description', 'lore']) expect(korean[field]).toMatch(HANGUL);
  });

  it('translates every achievement', () => {
    for (const [id, { name, description }] of Object.entries(ko.badges)) {
      expect(description, id).toMatch(HANGUL);
      expect(name, id).toMatch(HANGUL);
    }
  });
});
