import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("🌱  Seeding database...");

  // Upsert sample products so the seed is idempotent
  const products = await Promise.all([
    prisma.product.upsert({
      where: { stripePriceId: "price_starter_monthly" },
      update: {},
      create: {
        name: "Starter Plan",
        description: "Perfect for individuals and small projects.",
        priceInCents: 999,
        stripePriceId: "price_starter_monthly",
        imageUrl: "https://via.placeholder.com/400x300?text=Starter+Plan",
        active: true,
      },
    }),
    prisma.product.upsert({
      where: { stripePriceId: "price_pro_monthly" },
      update: {},
      create: {
        name: "Pro Plan",
        description: "Advanced features for growing teams.",
        priceInCents: 2999,
        stripePriceId: "price_pro_monthly",
        imageUrl: "https://via.placeholder.com/400x300?text=Pro+Plan",
        active: true,
      },
    }),
    prisma.product.upsert({
      where: { stripePriceId: "price_enterprise_monthly" },
      update: {},
      create: {
        name: "Enterprise Plan",
        description: "Unlimited scale with priority support.",
        priceInCents: 9999,
        stripePriceId: "price_enterprise_monthly",
        imageUrl: "https://via.placeholder.com/400x300?text=Enterprise+Plan",
        active: true,
      },
    }),
  ]);

  console.log(`✅  Seeded ${products.length} products:`);
  products.forEach((p) =>
    console.log(`   • ${p.name} — $${(p.priceInCents / 100).toFixed(2)}`)
  );
}

main()
  .catch((error) => {
    console.error("❌  Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
