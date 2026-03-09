const {
  Client,
  GatewayIntentBits,
  EmbedBuilder,
  PermissionFlagsBits,
} = require("discord.js");
const cron = require("node-cron");
const { readStore, writeStore } = require("./store");
require("dotenv").config();

const required = [
  "DISCORD_TOKEN",
  "BRIEFING_CHANNEL_ID",
  "ALLOWED_ROLE_ID",
];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Manglende env variabel: ${key}`);
  }
}

const TIMEZONE = process.env.TIMEZONE || "Europe/Copenhagen";
const DAILY_TIME = process.env.DAILY_TIME || "09:00";
const [hour, minute] = DAILY_TIME.split(":").map((v) => Number(v));

if (Number.isNaN(hour) || Number.isNaN(minute)) {
  throw new Error("DAILY_TIME skal være i format HH:MM, fx 09:00");
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers],
});

function todayISO() {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return formatter.format(new Date());
}

function isValidDate(dateString) {
  return /^\d{4}-\d{2}-\d{2}$/.test(dateString);
}

function getDateFromInteraction(interaction) {
  const provided = interaction.options.getString("dato");
  const date = provided || todayISO();
  if (!isValidDate(date)) {
    return { error: "Dato skal være i format YYYY-MM-DD" };
  }
  return { date };
}

function ensureDateRecord(store, date) {
  if (!store[date]) {
    store[date] = { hovedvaert: [], medvaert: [] };
  }
}

function hasAllowedRole(member) {
  return member.roles.cache.has(process.env.ALLOWED_ROLE_ID);
}

function formatMentions(userIds) {
  if (!userIds || userIds.length === 0) {
    return "Ingen";
  }
  return userIds.map((id, idx) => `${idx + 1}. <@${id}>`).join("\n");
}

function buildBriefingEmbed(date, hosts) {
  const hoved = hosts.hovedvaert[0] ? `<@${hosts.hovedvaert[0]}>` : "Ingen tilmeldt";

  return new EmbedBuilder()
    .setColor(0x2b2d31)
    .setTitle("Daglig Briefing - Bekræftet!")
    .addFields(
      { name: "Tidspunkt", value: "20:00", inline: true },
      { name: "Dato", value: date, inline: true },
      { name: "Mødested", value: "Briefing-rummet", inline: false },
      {
        name: "Hovedvært",
        value: hoved,
        inline: false,
      },
      {
        name: "Medværter",
        value: formatMentions(hosts.medvaert),
        inline: false,
      }
    )
    .setFooter({ text: `Bot ${new Date().getFullYear()}` })
    .setTimestamp();
}

async function sendBriefingMessage(date) {
  const channel = await client.channels.fetch(process.env.BRIEFING_CHANNEL_ID);
  if (!channel || !channel.isTextBased()) {
    throw new Error("BRIEFING_CHANNEL_ID peger ikke på en tekstkanal");
  }

  const store = readStore();
  ensureDateRecord(store, date);

  const embed = buildBriefingEmbed(date, store[date]);
  await channel.send({ embeds: [embed] });
}

client.once("ready", () => {
  console.log(`Bot er online som ${client.user.tag}`);

  const cronExpression = `${minute} ${hour} * * *`;
  cron.schedule(
    cronExpression,
    async () => {
      const date = todayISO();
      try {
        await sendBriefingMessage(date);
        console.log(`Daglig briefing sendt for ${date}`);
      } catch (error) {
        console.error("Kunne ikke sende daglig briefing:", error);
      }
    },
    { timezone: TIMEZONE }
  );

  console.log(`Daglig briefing planlagt til ${DAILY_TIME} (${TIMEZONE})`);
});

client.on("interactionCreate", async (interaction) => {
  if (!interaction.isChatInputCommand()) {
    return;
  }

  if (!["briefing-tilmeld", "briefing-afmeld", "briefing-status", "briefing-send"].includes(interaction.commandName)) {
    return;
  }

  const dateResult = getDateFromInteraction(interaction);
  if (dateResult.error) {
    await interaction.reply({ content: dateResult.error, ephemeral: true });
    return;
  }

  const date = dateResult.date;
  const store = readStore();
  ensureDateRecord(store, date);

  if (interaction.commandName === "briefing-status") {
    const embed = buildBriefingEmbed(date, store[date]);
    await interaction.reply({ embeds: [embed], ephemeral: true });
    return;
  }

  if (interaction.commandName === "briefing-send") {
    const canManageGuild = interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
    if (!canManageGuild) {
      await interaction.reply({
        content: "Du skal have 'Manage Server' for at bruge denne kommando.",
        ephemeral: true,
      });
      return;
    }

    try {
      await sendBriefingMessage(date);
      await interaction.reply({ content: `Briefing sendt for ${date}.`, ephemeral: true });
    } catch (error) {
      console.error(error);
      await interaction.reply({ content: "Kunne ikke sende briefing.", ephemeral: true });
    }
    return;
  }

  const member = await interaction.guild.members.fetch(interaction.user.id);
  if (!hasAllowedRole(member)) {
    await interaction.reply({
      content: "Du har ikke den nødvendige rolle til at melde dig på briefing.",
      ephemeral: true,
    });
    return;
  }

  if (interaction.commandName === "briefing-tilmeld") {
    const roleChoice = interaction.options.getString("rolle", true);
    const otherRole = roleChoice === "hovedvaert" ? "medvaert" : "hovedvaert";

    store[date].hovedvaert = store[date].hovedvaert.filter((id) => id !== interaction.user.id);
    store[date].medvaert = store[date].medvaert.filter((id) => id !== interaction.user.id);

    store[date][roleChoice].push(interaction.user.id);

    if (roleChoice === "hovedvaert" && store[date].hovedvaert.length > 1) {
      store[date].hovedvaert = [store[date].hovedvaert[0]];
      await interaction.reply({
        content:
          "Der kan kun være 1 hovedvært ad gangen. Du står allerede som medvært i stedet, eller en anden er først i køen.",
        ephemeral: true,
      });
      writeStore(store);
      return;
    }

    writeStore(store);
    await interaction.reply({
      content: `Du er tilmeldt som ${roleChoice === "hovedvaert" ? "hovedvært" : "medvært"} for ${date}.`,
      ephemeral: true,
    });
    return;
  }

  if (interaction.commandName === "briefing-afmeld") {
    const before = JSON.stringify(store[date]);
    store[date].hovedvaert = store[date].hovedvaert.filter((id) => id !== interaction.user.id);
    store[date].medvaert = store[date].medvaert.filter((id) => id !== interaction.user.id);

    writeStore(store);
    const after = JSON.stringify(store[date]);

    await interaction.reply({
      content: before !== after ? `Du er afmeldt fra briefing ${date}.` : `Du var ikke tilmeldt ${date}.`,
      ephemeral: true,
    });
  }
});

client.login(process.env.DISCORD_TOKEN);
