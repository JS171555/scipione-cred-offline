# Backup Rápido (Supabase)

O Backup Rápido é um destino opcional de nuvem na tela **Backup e restauração**. Os dois controles são **Backup** e **Restaurar**. Ele não substitui o ZIP local nem o Google Drive. Sem internet, os controles rápidos exibem uma mensagem e as demais funções do app continuam locais/offline.

## Como os dados trafegam

No navegador, o SCIPIONE CRED chama `createBackup(senha)` existente e gera o mesmo ZIP criptografado: PBKDF2-SHA256 com 600.000 iterações e AES-GCM-256. O navegador deriva também um identificador opaco de 256 bits a partir da senha por PBKDF2-SHA256 (600.000 iterações). A senha não é enviada às funções Vercel, ao Supabase, nem gravada em armazenamento pelo app. Somente o identificador opaco e um token temporário de upload/download passam pelo backend.

As funções Vercel usam a chave privilegiada somente no servidor para pedir ao Supabase uma autorização assinada para um único objeto fixo, no caminho `scipione-cred/v1/<identificador>/backup.zip`. O envio usa o endpoint assinado `/storage/v1/upload/resumable/sign` e TUS em partes de 6 MiB diretamente para o Supabase; o token `x-signature` acompanha a criação da sessão e cada envio de bloco (`PATCH`). O ZIP não atravessa nem é guardado pela função Vercel. Na restauração, uma URL assinada de download dura 120 segundos. O navegador chama `readBackup(bytes, senha)` para validar autenticação AES-GCM, hashes e relacionamentos; somente após validação e confirmação do modo passa os dados à rotina existente `restore(data, modo)`.

O identificador é determinístico para permitir encontrar o arquivo em outro aparelho sem conta adicional. Portanto, use uma senha exclusiva, forte e com pelo menos 12 caracteres. O mesmo texto de senha identifica o mesmo espaço de armazenamento nesta aplicação; pessoas que compartilhem a senha também compartilham o mesmo arquivo e o backup mais recente o substitui. A senha não pode ser recuperada. A proteção depende da força e do sigilo dessa senha. O ZIP armazenado permanece criptografado, mas a Vercel e o Supabase não podem restaurá-lo sem a senha fornecida pelo usuário no navegador.

O bucket é privado e não há rota para listar arquivos. Os endpoints aceitam somente POST same-origin e um identificador hexadecimal de tamanho fixo; eles não permitem escolher bucket, caminho ou operação Storage arbitrários. O service role ignora RLS, então a validação dos endpoints e a chave privada da Vercel são essenciais. Não crie políticas públicas/anon para este bucket. URLs assinadas são credenciais temporárias: não as compartilhe nem as registre.

## Variáveis de ambiente na Vercel

Cadastre estas três variáveis em **Project Settings → Environment Variables**, ao menos no ambiente **Production** (e também em Preview/Development se for usar lá). Marque `SUPABASE_SERVICE_ROLE_KEY` como Secret/sensível. Depois de salvar ou alterar variáveis, crie um novo deployment; valores não são retroativos.

```dotenv
SUPABASE_URL=https://SEU_PROJECT_REF.supabase.co
SUPABASE_SERVICE_ROLE_KEY=CHAVE_PRIVADA_SERVICE_ROLE_DO_PROJETO
SUPABASE_BACKUP_BUCKET=scipione-quick-backup
```

`SUPABASE_URL` é o Project URL HTTPS exibido nas configurações de API do projeto Supabase, sem caminho adicional. `SUPABASE_SERVICE_ROLE_KEY` deve ser a chave privada privilegiada do projeto (service role/secret key), nunca a publishable/anon key. `SUPABASE_BACKUP_BUCKET` deve corresponder exatamente ao bucket privado criado abaixo. Não use prefixos públicos como `NEXT_PUBLIC_`, não cole valores reais no repositório e não compartilhe `.env`.

O `.env.example` contém somente marcadores. O `.env` está ignorado pelo Git. As funções são `api/quick-backup-upload.js` e `api/quick-backup-download.js`; não precisam de SDK Supabase nem de dependências npm obrigatórias.

## Configuração do Supabase

1. Crie ou use o projeto Supabase e copie seu Project URL e a chave privada de servidor.
2. Em **Storage → Buckets**, crie o bucket `scipione-quick-backup` como **Private** (`public = false`). Não crie policy pública ou para `anon`.
3. Recomenda-se restringir o MIME a `application/zip` e definir um limite compatível com o volume máximo de anexos usado no app. O TUS envia blocos de 6 MiB; se a conexão cair, o envio atual não é retomado automaticamente, então inicie novamente pelo botão **Backup**. O teto efetivo continua sendo o limite configurado no bucket/plano do Supabase.
4. Cadastre as três variáveis na Vercel e faça novo deployment.
5. Abra o app pela origem Vercel HTTPS e valide Backup e Restaurar com uma senha de teste forte e dados fictícios. GitHub Pages e instalações em outras origens não têm estes endpoints Vercel, mas continuam com backup local e Google Drive.

O CSP do app permite conexões ao domínio de projeto `*.supabase.co` para o upload TUS e o download assinado. Se o projeto usar domínio personalizado do Supabase, o domínio correspondente também precisa ser incluído em `connect-src` de `index.html`.

## Verificações e mensagens

- `SUPABASE_URL`, `SUPABASE_BACKUP_BUCKET` ou `SUPABASE_SERVICE_ROLE_KEY` ausentes ou inválidas: a API responde com mensagem de configuração, sem expor o segredo.
- Projeto/bucket inexistente ou chave sem acesso: a API informa que a configuração Storage precisa ser conferida.
- Senha errada, ZIP adulterado ou conteúdo inválido: `readBackup` rejeita a restauração; nada é aplicado.
- Nenhum arquivo para a senha usada: a restauração é cancelada sem acessar outros caminhos do bucket.
- Restauração por **SUBSTITUIR** conserva a confirmação destrutiva; **MESCLAR** conserva as validações existentes de vínculos e saldos.

## Testes locais

Rode `npm test`. Para testar as rotas em ambiente local com Vercel, use `vercel dev` com as três variáveis configuradas. A rota depende da API serverless; uma origem estática como GitHub Pages não habilita Backup Rápido.

## Referências oficiais

- [Controle de acesso do Supabase Storage](https://supabase.com/docs/guides/storage/security/access-control) — buckets privados, RLS e privilégio do service key.
- [Uploads resumíveis TUS do Supabase Storage](https://supabase.com/docs/guides/storage/uploads/resumable-uploads) — blocos de 6 MiB, tokens assinados e recomendação para arquivos maiores.
- [Criação de URL assinada de upload](https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl) e [upload com URL assinada](https://supabase.com/docs/reference/javascript/file-buckets-uploadtosignedurl).
- [Funções Node.js da Vercel](https://vercel.com/docs/functions/runtimes/node-js) e [variáveis de ambiente da Vercel](https://vercel.com/docs/environment-variables).
