const { REST, Routes, SlashCommandBuilder } = require("discord.js");
require("dotenv").config();

const required = ["DISCORD_TOKEN", "CLIENT_ID", "GUILD_ID"];
for (const key of required) {
  if (!process.env[key]) {
    throw new Error(`Manglende env variabel: ${key}`);
  }
}

const commands = [
  new SlashCommandBuilder(Brefing)
    .setName("briefing-tilmeld")
    .setDescription("Meld dig til som hovedvært eller medvært for briefing")
    .addStringOption((option) =>
      option
        .setName("rolle")
        .setDescription("Vælg din briefingrolle")
        .setRequired(true)
        .addChoices(
          { name: "Hovedvært", value: "hovedvaert" },
          { name: "Medvært", value: "medvaert" }
        )
    )
    .addStringOption((option) =>
      option
        .setName("dato")
        .setDescription("Dato i format YYYY-MM-DD (valgfri, default i dag)")
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName("briefing-afmeld")
    .setDescription("Afmeld dig fra briefing")
    .addStringOption((option) =>
      option
        .setName("dato")
        .setDescription("Dato i format YYYY-MM-DD (valgfri, default i dag)")
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName("briefing-status")
    .setDescription("Vis hvem der er tilmeldt briefing")
    .addStringOption((option) =>
      option
        .setName("dato")
        .setDescription("Dato i format YYYY-MM-DD (valgfri, default i dag)")
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName("briefing-send")
    .setDescription("Send briefingbesked manuelt")
    .addStringOption((option) =>
      option
        .setName("dato")
        .setDescription("Dato i format YYYY-MM-DD (valgfri, default i dag)")
        .setRequired(false)
    ),
].map((cmd) => cmd.toJSON());

const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN);

async function deploy() {
  await rest.put(
    Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
    { body: commands }
  );
  console.log("Slash-kommandoer er deployet.");
}

deploy().catch((err) => {
  console.error(err);
  process.exit(1);
});
