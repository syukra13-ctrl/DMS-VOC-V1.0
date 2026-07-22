import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';

dotenv.config();

async function testConnection() {
  console.log('Database URL exists:', !!process.env.DATABASE_URL);
  
  const prisma = new PrismaClient({
    datasources: {
      db: {
        url: process.env.DATABASE_URL,
      },
    },
  });

  try {
    const count = await prisma.vocHeader.count();
    console.log('[DB TEST] Total existing VocHeader rows:', count);
    
    // Fetch a few existing VOC numbers
    const sampleTickets = await prisma.vocHeader.findMany({
      take: 5,
      select: {
        voc_number: true,
        driver_name: true,
        status: true,
      },
    });
    console.log('[DB TEST] Sample existing tickets in DB:', sampleTickets);
    
  } catch (err: any) {
    console.error('[DB TEST] Database connection/query failed:', err.message);
  } finally {
    await prisma.$disconnect();
  }
}

testConnection();
