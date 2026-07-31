import 'dotenv/config';
import path from 'node:path';

export const config = {
  databaseUrl: process.env.DATABASE_URL ?? 'file:../data/reviews.db',
  tmdbAccessToken: process.env.TMDB_ACCESS_TOKEN,
  tmdbApiBaseUrl: process.env.TMDB_API_BASE_URL ?? 'https://api.themoviedb.org/3',
  captureDirectory: path.resolve('data/captures'),
};
