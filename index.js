import { Client, GatewayIntentBits, EmbedBuilder } from 'discord.js';
import fs from 'fs';
import OpenAI from 'openai';

const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent, GatewayIntentBits.GuildVoiceStates] });

// ===== تنظیمات =====
const DISCORD_TOKEN = process.env.DISCORD_TOKEN; // توکن دیسکورد
const OPENAI_API_KEY = process.env.OPENAI_API_KEY; // کلید OpenAI
const VOICE_CHANNEL_ID = process.env.VOICE_CHANNEL_ID; // ID چنل صوتی
const MAX_QUIZ_PER_DAY = 3;

const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

// ===== بارگذاری داده‌ها =====
let usedQuestions = fs.existsSync('usedQuestions.json') ? JSON.parse(fs.readFileSync('usedQuestions.json')) : [];
let quizLimit = fs.existsSync('quizLimit.json') ? JSON.parse(fs.readFileSync('quizLimit.json')) : {};
let scores = {};

// ===== محدودیت روزانه =====
function canRunQuiz(guildId) {
    const today = new Date().toISOString().slice(0,10);
    if (!quizLimit[guildId] || quizLimit[guildId].date !== today) {
        quizLimit[guildId] = { date: today, count: 0 };
    }
    return quizLimit[guildId].count < MAX_QUIZ_PER_DAY;
}

function incrementQuizCount(guildId) {
    quizLimit[guildId].count += 1;
    fs.writeFileSync('quizLimit.json', JSON.stringify(quizLimit, null, 2));
}

// ===== دریافت سوال از OpenAI =====
async function generateQuestion() {
    let prompt = `یک سوال اطلاعات عمومی با جواب درست بساز و فقط JSON خروجی بده مانند: {"question": "...", "answer": "..."}. سوال نباید قبلی باشد.`;

    let response = await openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 150,
    });

    let content = response.choices[0].message.content;

    try {
        let q = JSON.parse(content);
        if (usedQuestions.includes(q.question)) return generateQuestion();
        usedQuestions.push(q.question);
        fs.writeFileSync('usedQuestions.json', JSON.stringify(usedQuestions, null, 2));
        return q;
    } catch(e) {
        return generateQuestion();
    }
}

// ===== بات آماده =====
client.once('ready', async () => {
    console.log(`Logged in as ${client.user.tag}`);

    // اتصال به چنل صوتی
    const guild = client.guilds.cache.first(); 
    const channel = guild.channels.cache.get(VOICE_CHANNEL_ID);
    if (channel && channel.isVoiceBased()) {
        try {
            await channel.join();
            console.log(`Connected to voice channel: ${channel.name}`);
        } catch (err) {
            console.error('Cannot join voice channel:', err);
        }
    }
});
// ===== دستور !quiz =====
client.on('messageCreate', async message => {
    if (message.content === '!quiz') {
        const guildId = message.guild.id;

        if (!canRunQuiz(guildId)) {
            return message.channel.send('امروز سه بار از دستور !quiz استفاده شده، لطفاً فردا دوباره امتحان کنید.');
        }

        incrementQuizCount(guildId);

        let loadingEmbed = new EmbedBuilder()
            .setTitle('Hollywood Server')
            .setDescription('در حال بارگیری سوالات...')
            .setColor(0xFFC0CB)
            .setFooter({ text: 'Developer : AMIN DARK KNIGHT 🦇' });

        await message.channel.send({ embeds: [loadingEmbed] });

        for (let i = 0; i < 30; i++) {
            let q = await generateQuestion();
            let questionEmbed = new EmbedBuilder()
                .setTitle('Hollywood Server')
                .setDescription(q.question)
                .setColor(0xFFFF00)
                .setFooter({ text: 'Developer : AMIN DARK KNIGHT 🦇' });

            await message.channel.send({ embeds: [questionEmbed] });

            let answered = false;
            const filter = m => !m.author.bot;
            const collector = message.channel.createMessageCollector({ filter, time: 8000 });

            collector.on('collect', m => {
                if (m.content.toLowerCase() === q.answer.toLowerCase()) {
                    scores[m.author.username] = (scores[m.author.username] || 0) + 1;
                    answered = true;
                    collector.stop();

                    let correctEmbed = new EmbedBuilder()
                        .setTitle('Hollywood Server')
                        .setDescription(`${m.author.username} پاسخ صحیح داد!`)
                        .setColor(0x00FF00)
                        .setFooter({ text: 'Developer : AMIN DARK KNIGHT 🦇' });

                    message.channel.send({ embeds: [correctEmbed] });
                }
            });

            collector.on('end', collected => {
                if (!answered) {
                    let answerEmbed = new EmbedBuilder()
                        .setTitle('Hollywood Server')
                        .setDescription(`زمان تمام شد! پاسخ درست: ${q.answer}`)
                        .setColor(0x00FF00)
                        .setFooter({ text: 'Developer : AMIN DARK KNIGHT 🦇' });
                    message.channel.send({ embeds: [answerEmbed] });
                }
            });

            await new Promise(resolve => setTimeout(resolve, 8500));
        }

        let finalEmbed = new EmbedBuilder()
            .setTitle('Hollywood Server')
            .setDescription('رتبه‌بندی نهایی:')
            .setColor(0xFF0000)
            .setFooter({ text: 'Developer : AMIN DARK KNIGHT 🦇' });

        Object.entries(scores).forEach(([player, score]) => {
            finalEmbed.addFields({ name: player, value: `${score} امتیاز`, inline: false });
        });

        message.channel.send({ embeds: [finalEmbed] });
    }

    // ===== دستور !score =====
    if (message.content === '!score') {
        let scoreEmbed = new EmbedBuilder()
            .setTitle('Hollywood Server')
            .setDescription('بهترین بازیکنان تاریخ بازی:')
            .setColor(0xFF0000)
            .setFooter({ text: 'Developer : AMIN DARK KNIGHT 🦇' });

        Object.entries(scores).forEach(([player, score]) => {
            scoreEmbed.addFields({ name: player, value: `${score} امتیاز`, inline: false });
        });

        message.channel.send({ embeds: [scoreEmbed] });
    }
});

// ===== ورود بات =====
client.login(DISCORD_TOKEN);