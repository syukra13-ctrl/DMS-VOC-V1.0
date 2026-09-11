import dotenv from 'dotenv';
dotenv.config();
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Fetching all users from masterUser...');
  const users = await prisma.masterUser.findMany();
  console.log(`Found ${users.length} users in database.`);

  let updatedCount = 0;

  for (const user of users) {
    const currentPerms: string[] = Array.isArray(user.permissions) ? [...user.permissions] : [];
    let changed = false;

    if (!currentPerms.includes('view_reports')) {
      currentPerms.push('view_reports');
      changed = true;
    }

    if (!currentPerms.includes('export_reports')) {
      currentPerms.push('export_reports');
      changed = true;
    }

    if (changed) {
      await prisma.masterUser.update({
        where: { employee_id: user.employee_id },
        data: {
          permissions: currentPerms
        }
      });
      console.log(`Updated user @${user.username} (${user.role}): added view_reports / export_reports`);
      updatedCount++;
    } else {
      console.log(`User @${user.username} (${user.role}) already has both permissions.`);
    }
  }

  console.log(`\nCompleted! Total users updated: ${updatedCount} of ${users.length}`);
}

main()
  .catch(err => {
    console.error('Error updating users:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
