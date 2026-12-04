import React from 'react';
import { Composition } from 'remotion';
import { Hero } from './Hero';
import { Film } from './Film';
import { Launch } from './Launch';
import { T3 } from './T3';
import { Launch2 } from './Launch2';

const base = { component: Hero, durationInFrames: 450, fps: 30, width: 1080, height: 1920 } as const;
export const Root = () => (
  <>
    <Composition id="HeroC" {...base} defaultProps={{ hook: 'C' as const, audio: 'mix' as const }} />
    <Composition id="HeroB" {...base} defaultProps={{ hook: 'B' as const, audio: 'mix' as const }} />
    <Composition id="HeroA" {...base} defaultProps={{ hook: 'A' as const, audio: 'mix' as const }} />
    <Composition id="Film" component={Film} durationInFrames={720} fps={30} width={1080} height={1920} defaultProps={{ audio: 'none' as const }} />
    <Composition id="Launch" component={Launch} durationInFrames={1200} fps={30} width={1080} height={1920} defaultProps={{ audio: false }} />
    <Composition id="T3" component={T3} durationInFrames={30} fps={30} width={1080} height={1920} />
    <Composition id="Launch2" component={Launch2} durationInFrames={1140} fps={30} width={1080} height={1920} defaultProps={{ audio: false }} />
    <Composition id="Launch2HQ" component={Launch2} durationInFrames={2280} fps={60} width={1080} height={1920} defaultProps={{ audio: true }} />
  </>
);
