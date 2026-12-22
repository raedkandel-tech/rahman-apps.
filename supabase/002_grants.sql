-- إصلاح: السماح للحسابات المسجّلة بقراءة بياناتها (الحماية تبقى عبر RLS)
grant usage on schema public to authenticated;
grant select on public.centers, public.profiles, public.user_roles, public.user_scopes, public.audit_log to authenticated;
grant execute on function public.is_manager()            to authenticated;
grant execute on function public.has_role(text)          to authenticated;
grant execute on function public.can_access(int, text)   to authenticated;
select 'تم الإصلاح ✅' as result;
