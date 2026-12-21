//! Agent HTTP partagé par les appels GitHub et les téléchargements.

use std::time::Duration;

/// Construit un agent HTTP qui s'identifie auprès de GitHub.
pub(crate) fn agent(read_timeout: Duration) -> ureq::Agent {
    ureq::AgentBuilder::new()
        .user_agent(concat!("AstralithLauncher/", env!("CARGO_PKG_VERSION")))
        .timeout_connect(Duration::from_secs(10))
        .timeout_read(read_timeout)
        .build()
}
