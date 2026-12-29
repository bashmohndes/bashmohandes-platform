-- بدّل البريد تحت ببريد حسابك المسجل في المنصة، ثم شغّله مرة واحدة في SQL Editor.
update public.profiles
set role = 'admin'
where id = (select id from auth.users where email = 'ضع-بريدك-هنا@example.com');

select p.name, p.role, u.email
from public.profiles p join auth.users u on u.id = p.id
where p.role = 'admin';
