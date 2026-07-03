import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';

// .env.local 파싱
const envPath = path.resolve(process.cwd(), '.env.local');
const envContent = fs.readFileSync(envPath, 'utf-8');
const env: Record<string, string> = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([^#=]+)\s*=\s*(.*)$/);
  if (match) {
    const key = match[1].trim();
    let value = match[2].trim();
    // 주석 제거
    const commentIndex = value.indexOf('#');
    if (commentIndex !== -1) {
      value = value.substring(0, commentIndex).trim();
    }
    env[key] = value;
  }
});

const supabase = createClient(
  env['NEXT_PUBLIC_SUPABASE_URL'],
  env['SUPABASE_SERVICE_ROLE_KEY']
);

async function test() {
  console.log('--- [favorites 테이블 데이터 현황] ---');
  const { data: favs, error: favsErr } = await supabase
    .from('favorites')
    .select('id, user_id, restaurant_id, created_at');
  
  if (favsErr) {
    console.error('Error fetching favorites:', favsErr);
    return;
  }

  console.log('Favs count:', favs.length);
  favs.forEach((f, idx) => {
    console.log(`[${idx + 1}] ID: ${f.id} | UserID: ${f.user_id} | RestaurantID: ${f.restaurant_id} | CreatedAt: ${f.created_at}`);
  });
}

test();
