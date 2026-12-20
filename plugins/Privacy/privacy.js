import ownerMiddleware from '../../utils/botUtil/Ownermiddleware.js';
export default async (context) => {

    await ownerMiddleware(context, async () => {

    const { client, m, pict } = context;
    await client.sendMessage(m.chat, { react: { text: '⌛', key: m.reactKey } });

const Myself = await client.decodeJid(client.user.id);
    
    const {
                readreceipts,
                profile,
                status,
                online,
                last,
                groupadd,
                calladd
        } = await client.fetchPrivacySettings(true);
        
        const fnn = `╭─❏ 「 PRIVACY SETTINGS」
│ Name: ${client.user.name}\n│ Online: ${online}\n│ Profile Picture: ${profile}\n│ Last Seen: ${last}\n│ Read Receipt: ${readreceipts}\n│ Group Add: ${groupadd}\n│ Status: ${status}\n│ Call Add: ${calladd}\n╰───────────────\n> ©𝐏𝐨𝐰𝐞𝐫𝐞𝐝 𝐁𝐲 𝐱𝐡_𝐜𝐥𝐢𝐧𝐭𝐨𝐧`;


const avatar = await client.profilePictureUrl(Myself, 'image').catch(_ => null);

await client.sendMessage(m.chat, { image: avatar ? { url: avatar } : pict, caption: fnn}) 


})

}
        
