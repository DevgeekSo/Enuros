/**
 * Scheduler Service — Background job scheduler for agent workflows.
 * Loads active schedules from Supabase and executes agents on time.
 * Uses node-cron for cron/daily/weekly schedules and setTimeout for one-time runs.
 */

const cron = require('node-cron');
const { supabaseAdmin } = require('./supabaseClient');
const { runAgentWorkflow } = require('./agentEngine');

// Active scheduled jobs
const activeJobs = new Map();

/**
 * Initialize the scheduler — loads all active schedules and starts them
 */
async function initScheduler() {
  console.log('[Scheduler] Initializing...');
  
  if (!supabaseAdmin) {
    console.warn('[Scheduler] No Supabase admin client. Scheduler disabled.');
    return;
  }

  try {
    // Load all active schedules
    const { data: schedules, error } = await supabaseAdmin
      .from('agent_schedules')
      .select('*, agents!inner(id, name, user_id, system_prompt, model, status, integration_ids, config, run_count)')
      .eq('is_active', true);

    if (error) throw error;

    for (const schedule of (schedules || [])) {
      if (schedule.agents?.status !== 'active') continue;
      scheduleAgent(schedule);
    }

    console.log(`[Scheduler] Loaded ${activeJobs.size} active schedules`);
  } catch (error) {
    console.error('[Scheduler] Init error:', error.message);
  }
}

/**
 * Schedule a single agent based on its schedule config
 */
function scheduleAgent(schedule) {
  const { id, agent_id, schedule_type, schedule_value, timezone, agents: agent } = schedule;
  
  // Cancel existing job if any
  cancelJob(id);

  try {
    switch (schedule_type) {
      case 'interval': {
        // Run every N minutes
        const minutes = parseInt(schedule_value, 10);
        if (isNaN(minutes) || minutes < 1) {
          console.warn(`[Scheduler] Invalid interval for schedule ${id}: ${schedule_value}`);
          return;
        }
        const cronExpr = `*/${minutes} * * * *`;
        const job = cron.schedule(cronExpr, () => executeScheduledAgent(schedule), { timezone: timezone || undefined });
        activeJobs.set(id, { job, type: 'cron', expression: cronExpr });
        console.log(`[Scheduler] Agent "${agent.name}" scheduled every ${minutes} minutes`);
        break;
      }

      case 'daily': {
        // Run daily at HH:MM
        const [hours, mins] = (schedule_value || '09:00').split(':').map(Number);
        const cronExpr = `${mins} ${hours} * * *`;
        const job = cron.schedule(cronExpr, () => executeScheduledAgent(schedule), { timezone: timezone || undefined });
        activeJobs.set(id, { job, type: 'cron', expression: cronExpr });
        console.log(`[Scheduler] Agent "${agent.name}" scheduled daily at ${schedule_value}`);
        break;
      }

      case 'weekly': {
        // schedule_value format: "day:HH:MM" e.g. "1:09:00" (Monday at 9 AM)
        const parts = schedule_value.split(':');
        const dayOfWeek = parseInt(parts[0], 10);
        const hours = parseInt(parts[1], 10);
        const mins = parseInt(parts[2], 10);
        const cronExpr = `${mins} ${hours} * * ${dayOfWeek}`;
        const job = cron.schedule(cronExpr, () => executeScheduledAgent(schedule), { timezone: timezone || undefined });
        activeJobs.set(id, { job, type: 'cron', expression: cronExpr });
        console.log(`[Scheduler] Agent "${agent.name}" scheduled weekly (day ${dayOfWeek} at ${parts[1]}:${parts[2]})`);
        break;
      }

      case 'cron': {
        // Direct cron expression
        if (!cron.validate(schedule_value)) {
          console.warn(`[Scheduler] Invalid cron expression for schedule ${id}: ${schedule_value}`);
          return;
        }
        const job = cron.schedule(schedule_value, () => executeScheduledAgent(schedule), { timezone: timezone || undefined });
        activeJobs.set(id, { job, type: 'cron', expression: schedule_value });
        console.log(`[Scheduler] Agent "${agent.name}" scheduled with cron: ${schedule_value}`);
        break;
      }

      case 'once': {
        // One-time execution at a specific datetime
        const targetTime = new Date(schedule_value).getTime();
        const now = Date.now();
        const delay = targetTime - now;

        if (delay <= 0) {
          console.log(`[Scheduler] One-time schedule ${id} already passed. Running now.`);
          executeScheduledAgent(schedule);
          return;
        }

        const timeout = setTimeout(() => {
          executeScheduledAgent(schedule);
          // Deactivate one-time schedule after execution
          if (supabaseAdmin) {
            supabaseAdmin
              .from('agent_schedules')
              .update({ is_active: false, updated_at: new Date().toISOString() })
              .eq('id', id)
              .then(() => {});
          }
          activeJobs.delete(id);
        }, delay);

        activeJobs.set(id, { timeout, type: 'once', targetTime });
        console.log(`[Scheduler] Agent "${agent.name}" scheduled once at ${schedule_value} (in ${Math.round(delay/1000/60)} minutes)`);
        break;
      }

      default:
        console.warn(`[Scheduler] Unknown schedule type: ${schedule_type}`);
    }
  } catch (error) {
    console.error(`[Scheduler] Failed to schedule agent ${agent_id}:`, error.message);
  }
}

/**
 * Execute a scheduled agent
 */
async function executeScheduledAgent(schedule) {
  const { id, agent_id, agents: agent } = schedule;
  
  console.log(`[Scheduler] Executing scheduled agent: "${agent.name}" (${agent_id})`);

  try {
    const result = await runAgentWorkflow(agent, agent.user_id, 'scheduled', (step, status, data) => {
      console.log(`[Scheduler] Agent "${agent.name}" step ${step}: ${status}`);
    });

    // Update schedule's last_run_at and compute next_run_at
    if (supabaseAdmin) {
      const nextRun = computeNextRun(schedule);
      await supabaseAdmin
        .from('agent_schedules')
        .update({
          last_run_at: new Date().toISOString(),
          next_run_at: nextRun,
          updated_at: new Date().toISOString()
        })
        .eq('id', id);
    }

    console.log(`[Scheduler] Agent "${agent.name}" completed successfully`);
  } catch (error) {
    console.error(`[Scheduler] Agent "${agent.name}" execution failed:`, error.message);
  }
}

/**
 * Compute the next run time for a schedule
 */
function computeNextRun(schedule) {
  const now = new Date();
  
  switch (schedule.schedule_type) {
    case 'interval': {
      const minutes = parseInt(schedule.schedule_value, 10);
      return new Date(now.getTime() + minutes * 60 * 1000).toISOString();
    }
    case 'daily': {
      const [hours, mins] = schedule.schedule_value.split(':').map(Number);
      const next = new Date(now);
      next.setHours(hours, mins, 0, 0);
      if (next <= now) next.setDate(next.getDate() + 1);
      return next.toISOString();
    }
    case 'weekly': {
      const parts = schedule.schedule_value.split(':');
      const dayOfWeek = parseInt(parts[0], 10);
      const hours = parseInt(parts[1], 10);
      const mins = parseInt(parts[2], 10);
      const next = new Date(now);
      next.setHours(hours, mins, 0, 0);
      const currentDay = next.getDay();
      const daysUntil = (dayOfWeek - currentDay + 7) % 7 || 7;
      next.setDate(next.getDate() + daysUntil);
      return next.toISOString();
    }
    case 'once':
      return null; // One-time, no next run
    default:
      return null;
  }
}

/**
 * Cancel a scheduled job
 */
function cancelJob(scheduleId) {
  const existing = activeJobs.get(scheduleId);
  if (existing) {
    if (existing.job) existing.job.stop();
    if (existing.timeout) clearTimeout(existing.timeout);
    activeJobs.delete(scheduleId);
  }
}

/**
 * Add or update a schedule at runtime (called when user creates/edits schedule)
 */
async function upsertSchedule(scheduleId) {
  if (!supabaseAdmin) return;

  const { data, error } = await supabaseAdmin
    .from('agent_schedules')
    .select('*, agents!inner(id, name, user_id, system_prompt, model, status, integration_ids, config, run_count)')
    .eq('id', scheduleId)
    .single();

  if (error || !data) {
    cancelJob(scheduleId);
    return;
  }

  if (data.is_active && data.agents?.status === 'active') {
    scheduleAgent(data);
  } else {
    cancelJob(scheduleId);
  }
}

/**
 * Remove a schedule at runtime
 */
function removeSchedule(scheduleId) {
  cancelJob(scheduleId);
}

/**
 * Get status of all active jobs (for debugging)
 */
function getActiveJobs() {
  const jobs = [];
  for (const [id, job] of activeJobs) {
    jobs.push({
      schedule_id: id,
      type: job.type,
      expression: job.expression || null,
      target_time: job.targetTime ? new Date(job.targetTime).toISOString() : null
    });
  }
  return jobs;
}

module.exports = {
  initScheduler,
  scheduleAgent,
  upsertSchedule,
  removeSchedule,
  cancelJob,
  getActiveJobs
};
