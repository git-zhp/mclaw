const { Octokit } = require('@octokit/rest');
const octokit = new Octokit();
octokit.repos.get({ owner: 'mclaw-dev', repo: 'skill-news' }).then(console.log).catch(console.error);
