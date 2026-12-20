-- Capital 50 AI — wording update for the published "What is Capital 50 AI?" guide: online platform
-- (not "for Pakistan") and crypto (USDT) deposits. Only replaces the old sentences, so other edits stay.
update public.blog_posts
   set body = replace(replace(body, 'Capital 50 AI is an investment platform for Pakistan. You put money', 'Capital 50 AI is an online investment platform. You put money'), 'You deposit and withdraw from your dashboard, using the payment methods shown there. Before', 'You deposit in USDT (TRC20 crypto) from your dashboard; the rupee amount is converted at the rate shown before you pay. Withdrawals go to a bank, wallet or USDT address in your own verified name. Before'),
       content_updated_at = now()
 where slug = 'what-is-capital-50-ai'
   and (body like '%Capital 50 AI is an investment platform for Pakistan. You put money%' or body like '%You deposit and withdraw from your dashboard, using the payment methods shown there. Before%');
