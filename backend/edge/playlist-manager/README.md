# Gerenciamento provisório de lista por código

Função isolada `playlist-manager`, sem alteração em `portal-control` ou no esquema do banco. Entrada por código/MAC de aparelho já registrado e ativo, sem chave, conforme decisão explícita do proprietário. Conhecer o código permite consultar os metadados e substituir a lista; isso não comprova posse do aparelho. Exigir chave nesta entrada após a atualização dos apps.

A sessão assinada tem duração de 30 minutos, escopo exclusivo de listas, ID fixo e vínculo com a chave interna atual. CAPTCHA usa a configuração existente e limites por identidade/IP/sessão. O navegador recebe somente nome, tipo e data; nunca recebe URL M3U, host, usuário ou senha armazenados. Alterar só o nome preserva a conexão no servidor. Trocar a conexão exige todos os novos dados. A sessão fica apenas na memória da página.

Uma lista sincronizada por aparelho, compatível com os aplicativos atuais. Código do Servidor é resolvido para Host ao salvar; este recurso não implementa failover de DNS. VIDAA permanece indisponível neste novo fluxo. Exclusão e múltiplas listas não foram adicionadas. Não altera pagamentos, licença, chave ou responsável; usa os RPCs existentes de gravação de lista.

Variáveis existentes do projeto: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (somente backend), TURNSTILE_ENABLED, TURNSTILE_SECRET_KEY. verify_jwt=false: ações públicas de entrada protegidas por CAPTCHA/rate limit; leitura/gravação exigem token próprio validado no handler.

Testes: `node --test backend/edge/playlist-manager/playlist-manager.test.mjs`. Os testes usam dados simulados. Não renovar licenças nem substituir listas reais para testar.
