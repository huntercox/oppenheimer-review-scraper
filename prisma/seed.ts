import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const themes = [
  'science-as-atmosphere',
  'great-man-mythology',
  'oppenheimer-glorification',
  'japanese-victims',
  'institutional-memory',
  'trinity-depiction',
  'formal-complexity',
  'prestige-casting',
  'personal-material',
  'technical-rigor',
  'historical-rigor',
  'moral-emphasis',
  'positive-craft',
  'emotional-impact',
  'performance-praise',
  'score-and-editing',
  'other',
];
const label = (slug: string) =>
  slug
    .split('-')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');

await prisma.movie.upsert({
  where: { id: 'oppenheimer-2023' },
  update: { title: 'Oppenheimer', releaseYear: 2023, tmdbId: 872585, imdbId: 'tt15398776' },
  create: {
    id: 'oppenheimer-2023',
    title: 'Oppenheimer',
    releaseYear: 2023,
    tmdbId: 872585,
    imdbId: 'tt15398776',
  },
});
for (const slug of themes)
  await prisma.themeTag.upsert({
    where: { slug },
    update: { label: label(slug) },
    create: { slug, label: label(slug), description: `Manual qualitative tag: ${label(slug)}` },
  });
await prisma.$disconnect();
